import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { pageKeyCookie } from '@frontpage/shared';
import type { GenericEndpointContext } from 'better-auth';
import { isAPIError } from 'better-auth/api';

// A sign-in is two cookies. The session cookie is out of the page's reach, so nothing that runs there can steal it, but
// the page can't delete it either. The page key can be deleted there, and the session cookie opens nothing without it:
// signing out works at once, with no connection.

// A browser stores the two one after the other, so a request can carry a new session before its page key.
const NEW_SESSION_MS = 60_000;

const LEAVING_PATHS = ['/sign-out', '/delete-user'];

/**
 * Lets a request in only with both cookies: a session cookie without its page key counts as nobody's from here on, and
 * its session ends, since the reader signed out there.
 *
 * @remarks Runs before every Better Auth route and every session check of ours (`auth.api` runs the same hooks). Signing out is let
 * through: it only ends the session.
 * @param ctx - The request, before its route runs.
 * @returns The change that takes its cookies out, for Better Auth's before hook; undefined to leave the request as it is.
 */
export async function refuseHalfSignIn(ctx: GenericEndpointContext): Promise<{ context: { headers: Headers } } | undefined> {
    if (ctx.path === '/sign-out')
        return undefined;

    const { authCookies, internalAdapter, secret } = ctx.context;
    const token = await ctx.getSignedCookie(authCookies.sessionToken.name, secret);

    if (!token || isPageKey(ctx.getCookie(cookieName(ctx)), pageKeyFor(token, secret)))
        return undefined;

    const session = (await internalAdapter.findSession(token))?.session;

    if (session && Date.now() - session.createdAt.getTime() > NEW_SESSION_MS)
        await internalAdapter.deleteSession(token);

    return { context: { headers: new Headers({ cookie: '' }) } };
}

/**
 * Sends the page key along with every session cookie, new or renewed, and takes it away when the reader leaves.
 *
 * @param ctx - The request, after its route ran.
 * @param returned - The route's answer, or the error it ended with.
 */
export function sendPageKey(ctx: GenericEndpointContext, returned: unknown): void {
    const { newSession } = ctx.context;
    const isLeaving = LEAVING_PATHS.includes(ctx.path) && !isAPIError(returned);

    if (!newSession && !isLeaving)
        return;

    const { authCookies, secret } = ctx.context;
    const attributes = { ...authCookies.sessionToken.attributes, httpOnly: false };

    if (newSession)
        ctx.setCookie(cookieName(ctx), pageKeyFor(newSession.session.token, secret), attributes);
    else
        ctx.setCookie(cookieName(ctx), '', { ...attributes, maxAge: 0 });
}

/**
 * The page key's cookie on this deployment.
 *
 * @param ctx - Any request.
 * @returns Its name.
 */
function cookieName(ctx: GenericEndpointContext): string {
    return pageKeyCookie(ctx.context.options.advanced?.cookiePrefix);
}

/**
 * The page key of a session. Nothing is stored: only this server can work it out.
 *
 * @remarks Signed with a key of its own: the session cookie carries its token signed with the secret itself, so the same
 * signature here would hand the page key to whoever has that cookie.
 * @param token - The session's token.
 * @param secret - Better Auth's secret.
 * @returns The key, 43 characters.
 */
function pageKeyFor(token: string, secret: string): string {
    const key = Buffer.from(hkdfSync('sha256', secret, '', 'frontpage-page-key', 32));

    return createHmac('sha256', key).update(token).digest('base64url');
}

/**
 * Compares in the same time whatever is wrong, so the answer's speed says nothing about the right key.
 *
 * @param given - What the browser sent, if anything.
 * @param expected - The right key.
 * @returns Whether they are the same.
 */
function isPageKey(given: string | null | undefined, expected: string): boolean {
    const [a, b] = [Buffer.from(given ?? ''), Buffer.from(expected)];

    return a.length === b.length && timingSafeEqual(a, b);
}
