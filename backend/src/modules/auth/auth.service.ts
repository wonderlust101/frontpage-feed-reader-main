import {
    CODE_LENGTH,
    CODE_LIFETIME_MINUTES,
    isReadableName,
    MAX_NAME_LENGTH,
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
    RESET_TOKEN_MINUTES,
} from '@frontpage/shared';
import { betterAuth, type GenericEndpointContext } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../../config/env';
import type { Database } from '../../db';
import { sendEmail, type Email } from '../../lib/email';
import { logger } from '../../config/logger';
import { describeError } from '../../lib/error-code';
import { checkConfirmation, CONFIRM_EMAIL_PATH, endUnprovenAccess, isConfirmed, offerNewPassword } from './auth.confirmation';
import { deleteReader } from './auth.deletion';
import { cancelEmailCodes, cancelResetLinks, checkEmailChange, EMAIL_IN_USE } from './auth.email-change';
import { createUndoToken, hasEmail, moveEmail } from './auth.email-undo';
import { accountDeletedEmail, emailChangeCodeEmail, emailChangedEmail, passwordChangedEmail, passwordResetEmail, verificationCodeEmail } from './auth.emails';
import { createHourlyLimit, inboxOf, type HourlyLimit } from './auth.hourly-limit';
import { refuseHalfSignIn, sendPageKey } from './auth.page-key';
import { endAccess, endOtherSessions, endOutdatedSession, replacePassword } from './auth.password-change';
import { accounts, sessions, users, verifications } from './auth.schema';

export type Auth = ReturnType<typeof createAuth>;

interface RateLimitRule { window: number; max: number }

interface UserFields { name?: unknown; image?: unknown }

type SendAuthEmail = (email: Email) => Promise<void>;

const SESSION_DAYS = 30;
const SECONDS_PER_DAY = 60 * 60 * 24;
const DEV_RATE_LIMIT_DIVISOR = 10;
// Per inbox, on top of the limits per visitor: many visitors could flood one, or keep guessing at one account's codes. 5
// codes are 15 guesses an hour.
const CODES_PER_HOUR = 5;
const RESET_LINKS_PER_HOUR = 5;
// Per visitor. The library's own limit (3 tries in 10 seconds) lets one make a thousand.
const SIGN_UPS_PER_HOUR = 10;
const SIGN_UP_PATH = '/sign-up/email';
const SEND_CODE_PATH = '/email-otp/send-verification-otp';
// The longest address there is. The library takes any length, and an address that is counted stays in memory for an hour or two.
const MAX_EMAIL_LENGTH = 254;
// Real ones have up to about 300. A sign-in keeps what the browser sends, which can be 16 KB.
const MAX_USER_AGENT_LENGTH = 512;
// Better Auth's normal limit, for the two routes that change an email: the code plugin's 3 a minute per address would cut
// in before ours, which count by reader (auth.routes.ts, and 3 wrong tries per code).
const EMAIL_CHANGE_RATE_LIMIT: RateLimitRule = { window: 10, max: 100 };

const emailsUnderWay = new Set<Promise<void>>();

/**
 * Creates the Better Auth instance: email + password, sessions in Postgres, password reset by link and email
 * verification by code. server.ts creates it once with the server's database; tests create their own.
 *
 * @param database - The database its tables live in.
 * @param send - Delivers the auth emails; tests pass one that records them.
 * @returns The instance; its `api` reads sessions and its handler answers /api/auth/*.
 */
// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types -- Better Auth's type follows this config; Auth is derived from it.
export function createAuth(database: Database, send: SendAuthEmail = deliverEmail) {
    // The site the emails' images and links come from; production refuses an empty WEB_ORIGIN (config/env.ts).
    const siteUrl = env.WEB_ORIGINS[0] ?? '';
    // Asking counts for any address, or the answer would tell which have an account. Only codes that were sent count against
    // the one a new account gets: a stranger could use up the others before there is an account. One hour for both, so there
    // are never more sent than asked for, and the answer to who asks depends on the asking alone.
    const codesSent = createHourlyLimit(CODES_PER_HOUR);
    const codesAskedFor = createHourlyLimit(CODES_PER_HOUR, codesSent);
    const resetLinks = createHourlyLimit(RESET_LINKS_PER_HOUR);
    const signUps = createHourlyLimit(SIGN_UPS_PER_HOUR);
    // New accounts whose code was not sent, until their sign-up is answered. The library waits for sendVerificationOTP before
    // that, as long as it is given no `advanced.backgroundTasks`.
    const withoutCode = new Set<string>();
    // Not awaited, so the response time doesn't reveal whether the email exists. Building is guarded too: the reader's
    // request has already succeeded, so a broken email is logged, never turned into an error for them.
    const notify = (build: () => Email): void => {
        try {
            const sending = send(build()).finally(() => emailsUnderWay.delete(sending));

            emailsUnderWay.add(sending);
        } catch (err) {
            logger.error({ error: describeError(err) }, 'Email failed to build');
        }
    };

    return betterAuth({
        appName: 'Frontpage',
        baseURL: env.AUTH_URL,
        secret: env.AUTH_SECRET,
        trustedOrigins: env.WEB_ORIGINS,
        database: drizzleAdapter(database, {
            provider: 'pg',
            schema: { user: users, session: sessions, account: accounts, verification: verifications },
        }),
        emailAndPassword: {
            enabled: true,
            minPasswordLength: MIN_PASSWORD_LENGTH,
            maxPasswordLength: MAX_PASSWORD_LENGTH,
            resetPasswordTokenExpiresIn: RESET_TOKEN_MINUTES * 60,
            revokeSessionsOnPasswordReset: true,
            sendResetPassword: async ({ user, token }) => {
                // Taken back by an older address since it was asked for: this inbox must not get a way in.
                if (!(await hasEmail(database, user)))
                    return;

                // The answer to whoever asked stays the same, and the links already sent keep working.
                if ((await resetLinks.count(inboxOf(user.email))) > 0)
                    return;

                notify(() => {
                    // Always our own page, not the address asked for: a real email of ours must not carry its token anywhere else.
                    const page = new URL('/reset-password', siteUrl);

                    page.searchParams.set('token', token);

                    return passwordResetEmail(user, page.href, siteUrl);
                });
            },
            // Only to a verified address: an unverified one may belong to someone else, who never made this account.
            onPasswordReset: async ({ user }) => {
                // Taken back by an older address since the link was spent: whoever had the link chose this password.
                if (!(await hasEmail(database, user))) {
                    await endAccess(database, user.id);

                    throw new APIError('BAD_REQUEST', { code: 'INVALID_TOKEN', message: 'Invalid token' });
                }

                await endOtherSessions(database, user.id);

                if (user.emailVerified)
                    notify(() => passwordChangedEmail(user, siteUrl, new Date(), 'reset'));
            },
        },
        user: {
            deleteUser: {
                enabled: true,
                // All of it here, in one step: what Better Auth deletes after this is already gone.
                beforeDelete: async (user) => {
                    const wasDeleted = await deleteReader(database, user);

                    if (wasDeleted && user.emailVerified)
                        notify(() => accountDeletedEmail(user, siteUrl, new Date()));
                },
            },
        },
        // With overrideDefaultEmailVerification below, this core sendOnSignUp (not the plugin's sendVerificationOnSignUp) emails the code.
        emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true },
        plugins: [
            emailOTP({
                otpLength: CODE_LENGTH,
                expiresIn: CODE_LIFETIME_MINUTES * 60,
                overrideDefaultEmailVerification: true,
                storeOTP: 'hashed',
                changeEmail: { enabled: true },
                sendVerificationOTP: async ({ email, otp, type }, ctx) => {
                    if (type === 'change-email') {
                        await codesSent.count(inboxOf(email));
                        notify(() => emailChangeCodeEmail(email, otp, siteUrl));
                    }

                    // A confirmed address gets none, and the answer can't say so: it would tell who has an account.
                    if (type !== 'email-verification' || (ctx && (await isConfirmed(ctx, email))))
                        return;

                    const isForSignUp = ctx?.request && !new URL(ctx.request.url).pathname.endsWith(SEND_CODE_PATH);

                    // One asked for by itself was counted before its route ran.
                    if (isForSignUp)
                        await codesAskedFor.count(inboxOf(email));

                    if ((await codesSent.count(inboxOf(email))) === 0) {
                        notify(() => verificationCodeEmail(email, otp, siteUrl));

                        return;
                    }

                    // The account is made all the same: refused, a stranger's sign-ups could keep this inbox from having one.
                    if (isForSignUp)
                        withoutCode.add(email);

                    // Nobody has it, so nobody would hear of guesses at it.
                    await ctx?.context.internalAdapter.deleteVerificationByIdentifier(`email-verification-otp-${email}`);
                },
            }),
        ],
        // On the record, not the routes, so every path that writes a user is checked.
        databaseHooks: {
            account: {
                update: {
                    before: async ({ password }, ctx) => {
                        if (!password || ctx?.path !== '/change-password')
                            return undefined;

                        await replacePassword(database, ctx, password);

                        // Written above: the library's own write would not look at what it replaces.
                        return false;
                    },
                },
            },
            session: {
                create: {
                    before: async ({ userAgent }) => ({ data: { userAgent: userAgent?.slice(0, MAX_USER_AGENT_LENGTH) } }),
                },
            },
            user: {
                create: {
                    before: async (user, ctx) => {
                        const checked = checkUser(user);

                        await limitSignUps(ctx, signUps.count);

                        return checked;
                    },
                },
                update: {
                    // For a signed-in reader changing their own email: a write without a session cancels nothing. Before the
                    // switch: if this fails, the email stays, rather than leaving links that the old inbox can use.
                    before: async (changes, ctx) => {
                        const signedIn = ctx?.context.session;

                        // Written here, in one step with what goes with it: the library's own write would come after.
                        if (changes.email && signedIn && changes.email !== signedIn.user.email) {
                            await moveEmail(database, { id: signedIn.session.id, user: signedIn.user }, changes.email);

                            return false;
                        }

                        if (changes.email && signedIn)
                            await cancelResetLinks(database, signedIn.user.id);

                        if (changes.email && changes.emailVerified && ctx?.path === CONFIRM_EMAIL_PATH)
                            await endUnprovenAccess(database, ctx, changes.email);

                        return checkUser(changes);
                    },
                },
            },
        },
        hooks: {
            before: createAuthMiddleware(async (ctx) => {
                const refused = await refuseHalfSignIn(ctx);

                // Without this, Better Auth deletes with no password at all when the sign-in is under a day old.
                if (ctx.path === '/delete-user' && !(ctx.body as { password?: unknown } | undefined)?.password)
                    throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD', message: 'Enter your password.' });

                // Sign-up looks the email up before it writes the user, where databaseHooks check the name: a bad name would
                // tell who has an account without making one or sending an email.
                // The same for a visitor who can't make one any more.
                if (ctx.path === SIGN_UP_PATH) {
                    refuseLongEmail(ctx.body?.email);
                    checkUser({ ...(ctx.body as UserFields) });
                    await limitSignUps(ctx, signUps.check);
                }

                if (ctx.path === '/email-otp/request-email-change') {
                    await checkEmailChange(ctx);
                    await limitCodes(ctx.body?.newEmail, codesAskedFor);
                }

                if (ctx.path === SEND_CODE_PATH)
                    await limitCodes(ctx.body?.email, codesAskedFor);

                if (ctx.path === CONFIRM_EMAIL_PATH)
                    await checkConfirmation(ctx);

                return refused;
            }),
            // After hooks run even when the route failed (the result is then an APIError).
            after: createAuthMiddleware(async (ctx) => {
                await endOutdatedSession(ctx);
                await endReplacedSession(ctx);
                sendPageKey(ctx, ctx.context.returned);

                if (ctx.path === CONFIRM_EMAIL_PATH)
                    return offerNewPassword(ctx, ctx.context.returned);

                // The site says "we sent you a code" unless it is told otherwise.
                if (ctx.path === SIGN_UP_PATH && !isAPIError(ctx.context.returned) && withoutCode.delete(String(ctx.body?.email).toLowerCase()))
                    return ctx.json({ ...(ctx.context.returned as object), isCodeSent: false });

                if (ctx.path === '/email-otp/change-email') {
                    const { returned, session } = ctx.context;

                    // Taken while the code was on its way: the library says so in words only, with no code for the site to read.
                    if (isAPIError(returned) && returned.body?.message === 'Email already in use')
                        throw new APIError('BAD_REQUEST', EMAIL_IN_USE);

                    if (!isAPIError(returned) && session) {
                        // The session was read before the change, so this is the old address, and whether it was verified.
                        if (session.user.emailVerified) {
                            const undoUrl = await createUndoLink(database, session.user, siteUrl);

                            notify(() => emailChangedEmail(session.user, siteUrl, new Date(), undoUrl));
                        }
                    }
                }

                // Better Auth has no callback for an in-app password change. A wrong current password must not cancel a code or
                // send "your password was changed".
                if (ctx.path !== '/change-password' || isAPIError(ctx.context.returned))
                    return undefined;

                // Optional, so a Better Auth change to this result can't throw after the password has already changed.
                const user = (ctx.context.returned as { user?: { id: string; email: string; name: string; emailVerified: boolean } } | undefined)?.user;

                if (!user)
                    return undefined;

                // The password has changed by now, so a failure here must not say otherwise.
                try {
                    await cancelEmailCodes(database, user.id);
                } catch (err) {
                    logger.error({ error: describeError(err) }, 'Email codes not cancelled');
                }

                // It has a new session of its own only when the others were to be signed out.
                if (ctx.context.newSession)
                    await endOtherSessions(database, user.id, ctx.context.newSession.session.token);

                if (user.emailVerified)
                    notify(() => passwordChangedEmail(user, siteUrl, new Date(), 'account'));

                return undefined;
            }),
        },
        session: {
            expiresIn: SESSION_DAYS * SECONDS_PER_DAY,
            updateAge: SECONDS_PER_DAY,
        },
        // Better Auth only rate-limits in production, so keep it on outside tests, with windows a tenth as long locally.
        // Session checks are never limited: they come from the site's few server IPs and need a valid cookie anyway.
        rateLimit: {
            enabled: env.NODE_ENV !== 'test',
            customRules: {
                '/get-session': false,
                // Above '/**': the first match wins.
                '/email-otp/request-email-change': EMAIL_CHANGE_RATE_LIMIT,
                '/email-otp/change-email': EMAIL_CHANGE_RATE_LIMIT,
                ...(env.NODE_ENV === 'production' ? {} : { '/**': shortenRateLimitWindow }),
            },
        },
        // A crash (not one of Better Auth's own 4xx, which it still answers) goes to our error handler: logged described
        // and answered with the standard JSON 500. Otherwise better-call prints the raw error, SQL values included.
        onAPIError: { throw: true },
        // `info` would print emails: sign-up logs "Sign-up attempt for existing email: <email>" there (better-auth sign-up.mjs).
        logger: { level: 'warn', log: logBetterAuth },
        advanced: {
            // One query per session check (session joined to its user) instead of two; needs the relations in auth.schema.ts.
            database: { joins: true },
            // Site and API share one domain, so the cookie is set for all of it; unset locally, where ports already share cookies.
            crossSubDomainCookies: env.AUTH_COOKIE_DOMAIN ? { enabled: true, domain: env.AUTH_COOKIE_DOMAIN } : undefined,
            // A different name on staging keeps production's cookie (set for all of readfrontpage.com) out; proxy.ts reads it too.
            cookiePrefix: env.AUTH_COOKIE_PREFIX,
            // Railway's edge puts the reader's IP in X-Real-IP; rate limits and sessions use it (locally it falls back to 127.0.0.1).
            ipAddress: { ipAddressHeaders: ['x-real-ip'] },
            // Better Auth skips its origin and redirect-address checks when NODE_ENV is 'test'; always run them, so tests prove they work.
            disableOriginCheck: false,
        },
    });
}

/**
 * Waits for the emails on their way. No request does, so a server that stops would lose them, and one of them is the only way
 * back into a stolen account.
 *
 * @returns Once each was sent or given up.
 */
export async function finishEmails(): Promise<void> {
    await Promise.allSettled(emailsUnderWay);
}

/**
 * Checks what is about to be saved to a user record, and trims its name.
 *
 * @remarks Better Auth accepts any string for both, and always sends the `name` key, undefined when it isn't changing.
 * @param fields - The fields being written.
 * @returns The fields to save, in the shape Better Auth's database hooks expect.
 * @throws {APIError} IMAGE_NOT_ALLOWED (400) for a picture: nothing shows one, and every session check would load it.
 * @throws {APIError} INVALID_NAME (400) when the name is blank, too long or not readable text.
 */
function checkUser<T extends UserFields>(fields: T): { data: T } {
    if (fields.image != null)
        throw new APIError('BAD_REQUEST', { code: 'IMAGE_NOT_ALLOWED', message: 'Profile pictures aren\'t supported.' });

    if (fields.name === undefined)
        return { data: fields };

    const name = typeof fields.name === 'string' ? fields.name.trim() : '';

    if (name.length > MAX_NAME_LENGTH || !isReadableName(name))
        throw new APIError('BAD_REQUEST', { code: 'INVALID_NAME', message: `Enter a name of up to ${MAX_NAME_LENGTH} characters.` });

    return { data: { ...fields, name } };
}

/**
 * Ends the session a browser had when it was just given another one (signing in again, confirming the email): nothing can
 * use the old one any more, and it would be listed as a second device until it expired.
 *
 * @param ctx - The request, after its route ran.
 */
async function endReplacedSession(ctx: GenericEndpointContext): Promise<void> {
    const newToken = ctx.context.newSession?.session.token;
    const oldToken = newToken && (await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret));

    if (!oldToken || oldToken === newToken)
        return;

    // The route has already done its work: failing now would lose the new cookie, and after a password change the notice.
    try {
        await ctx.context.internalAdapter.deleteSession(oldToken);
    } catch (err) {
        logger.error({ error: describeError(err) }, 'Old session not ended');
    }
}

/**
 * The link that gives the account back, for the email to its old address.
 *
 * @param database - Database to write.
 * @param reader - The reader as they were before the change.
 * @param siteUrl - The website.
 * @returns The link, its token in the #fragment, which browsers never send to a server, so no log has it. Null when the account
 * went back to an older address, or it couldn't be stored: the email has changed by now, and has other advice then.
 */
async function createUndoLink(database: Database, reader: { id: string; email: string }, siteUrl: string): Promise<string | null> {
    try {
        const token = await createUndoToken(database, reader);

        return token && new URL(`/undo-email-change#token=${token}`, siteUrl).href;
    } catch (err) {
        logger.error({ error: describeError(err) }, 'Undo link not made');

        return null;
    }
}

/**
 * Limits the accounts made from one IP address. Checked before the sign-up runs, and counted as an account is about to be
 * written, so a taken email or a bad password uses up none.
 *
 * @remarks The address is `X-Real-IP`, as for every other limit (visitorOf in middleware/rate-limit.ts says why it can be
 * trusted). Without one nobody is counted: locally, and when our own code makes the account.
 * @param ctx - The sign-up; null outside a request.
 * @param secondsUntilNext - The limit's `check` or `count`.
 * @throws {APIError} TOO_MANY_SIGN_UPS (429) past the limit, with the wait in `X-Retry-After`.
 */
async function limitSignUps(ctx: GenericEndpointContext | null, secondsUntilNext: HourlyLimit['count']): Promise<void> {
    const address = ctx?.request?.headers.get('x-real-ip');
    const waitSeconds = address ? await secondsUntilNext(ipKeyGenerator(address)) : 0;

    if (waitSeconds > 0) {
        throw new APIError(
            'TOO_MANY_REQUESTS',
            { code: 'TOO_MANY_SIGN_UPS', message: 'Too many new accounts. Try again later.' },
            { 'X-Retry-After': String(waitSeconds) },
        );
    }
}

/**
 * Limits the codes sent to one inbox, known or not, so the answer doesn't tell which addresses have an account.
 *
 * @param email - The address from the request's body, unchecked: what isn't one is left to the library to refuse.
 * @param codesAskedFor - Counts this one.
 * @throws {APIError} INVALID_EMAIL (400) as {@link refuseLongEmail}.
 * @throws {APIError} TOO_MANY_REQUESTS (429) past the limit, with the wait in `X-Retry-After`, as the library's own.
 */
async function limitCodes(email: unknown, codesAskedFor: HourlyLimit): Promise<void> {
    refuseLongEmail(email);

    const waitSeconds = typeof email === 'string' ? await codesAskedFor.count(inboxOf(email)) : 0;

    if (waitSeconds > 0)
        throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many codes. Try again later.' }, { 'X-Retry-After': String(waitSeconds) });
}

/**
 * Refuses an address too long to be one, before anything counts or stores it.
 *
 * @param email - The address from the request's body, unchecked.
 * @throws {APIError} INVALID_EMAIL (400) over {@link MAX_EMAIL_LENGTH} characters, as the library's own.
 */
function refuseLongEmail(email: unknown): void {
    if (typeof email === 'string' && email.length > MAX_EMAIL_LENGTH)
        throw new APIError('BAD_REQUEST', { code: 'INVALID_EMAIL', message: 'Invalid email' });
}

/**
 * Shortens a rate-limit window outside production to a tenth, so local testing rarely waits but still hits the limits.
 *
 * @param _fetchRequest - The request (unused).
 * @param rule - Better Auth's rule for the route.
 * @returns The rule with its window divided by 10.
 */
function shortenRateLimitWindow(_fetchRequest: Request, rule: RateLimitRule): RateLimitRule {
    return { ...rule, window: Math.ceil(rule.window / DEV_RATE_LIMIT_DIVISOR) };
}

/**
 * Logs one of Better Auth's log lines through our logger at the same level, every error in it described.
 *
 * @remarks Never logs SQL values, Postgres messages or detail: a message that isn't a string, and arguments other than
 * strings and numbers, go through `describeError`.
 * @param level - The line's level.
 * @param message - Better Auth's message; typed a string, but some routes pass the caught error itself.
 * @param args - What it logs with the message, e.g. the error.
 */
function logBetterAuth(level: 'debug' | 'info' | 'warn' | 'error', message: unknown, ...args: unknown[]): void {
    const text = typeof message === 'string' ? message : describeError(message);

    logger[level]({ args: args.map((arg) => (typeof arg === 'string' || typeof arg === 'number' ? arg : describeError(arg))) }, `Better Auth: ${text}`);
}

/**
 * Sends an auth email with the server's settings. Logs a failure and never throws, because nobody is waiting on it.
 *
 * @param email - The email.
 */
async function deliverEmail(email: Email) {
    try {
        await sendEmail(email, {
            apiKey: env.RESEND_API_KEY,
            from: env.EMAIL_FROM,
            production: env.NODE_ENV === 'production',
            mailpitUrl: env.MAILPIT_URL,
            logger,
        });
    } catch (err) {
        logger.error({ subject: email.subject, error: describeError(err) }, 'Email failed');
    }
}
