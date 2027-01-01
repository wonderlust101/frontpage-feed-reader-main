import { randomBytes } from 'node:crypto';
import { RESET_TOKEN_MINUTES } from '@frontpage/shared';
import type { GenericEndpointContext } from 'better-auth';
import { APIError, isAPIError } from 'better-auth/api';
import { logger } from '../../config/logger';
import type { Database } from '../../db';
import { describeError } from '../../lib/error-code';
import { endAccess } from './auth.password-change';

const INVALID_CODE = { code: 'INVALID_OTP', message: 'Invalid OTP' };

/** Better Auth's route that takes the emailed code, confirms the address and signs the reader in. */
export const CONFIRM_EMAIL_PATH = '/email-otp/verify-email';

/**
 * Refuses a code for an account whose email is confirmed already. The right code signs in, so it would be a second way
 * into any account, without its password.
 *
 * @param ctx - The request to CONFIRM_EMAIL_PATH, before the route runs.
 * @throws {APIError} INVALID_OTP (400), as for a wrong code or an unknown address, so it doesn't tell who has an account.
 */
export async function checkConfirmation(ctx: GenericEndpointContext): Promise<void> {
    const { email } = (ctx.body ?? {}) as { email?: unknown };

    if (typeof email === 'string' && (await isConfirmed(ctx, email)))
        throw new APIError('BAD_REQUEST', INVALID_CODE);
}

/**
 * Whether an address belongs to an account that has confirmed it.
 *
 * @param ctx - The request, for the library's own way to look an address up.
 * @param email - The address, in any case.
 * @returns False for an unknown or unconfirmed one.
 */
export async function isConfirmed(ctx: GenericEndpointContext, email: string): Promise<boolean> {
    return (await ctx.context.internalAdapter.findUserByEmail(email))?.user.emailVerified ?? false;
}

/**
 * Takes the account from whoever signed up, when the code is entered in a browser that isn't signed in to it: anybody
 * can sign up with somebody else's address, and would share the account with its owner from then on. Their password and
 * sessions go; the reader chooses a new password ({@link offerNewPassword}).
 *
 * @remarks Runs just before the address is marked confirmed: if it fails, the address stays unconfirmed. Someone who
 * signed up on a laptop and enters the code on their phone looks the same, and chooses a password again too.
 * @param database - Database to write.
 * @param ctx - The request to CONFIRM_EMAIL_PATH, its code found right.
 * @param email - The address being confirmed.
 * @throws {APIError} INVALID_OTP (400) when no account has the address any more: whoever signed up has just moved it to another.
 */
export async function endUnprovenAccess(database: Database, ctx: GenericEndpointContext, email: string): Promise<void> {
    const account = await ctx.context.internalAdapter.findUserByEmail(email);
    const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
    // Not getSessionFromCtx: it answers null when the read fails, and the reader's own browser would count as another.
    const session = token ? await ctx.context.internalAdapter.findSession(token) : null;

    if (!account)
        throw new APIError('BAD_REQUEST', INVALID_CODE);

    if (session?.user.id === account.user.id && session.session.expiresAt > new Date())
        return;

    await endAccess(database, account.user.id);
}

/**
 * Adds a `passwordToken` to the answer when the reader who just confirmed has no password: what a reset link carries, for
 * `/reset-password`, handed over directly since the code has proven the inbox is theirs.
 *
 * @remarks They are confirmed and signed in by now, so a failure is logged and costs them only a reset link later.
 * @param ctx - The request to CONFIRM_EMAIL_PATH, after the route ran.
 * @param returned - The route's answer, or the error it ended with.
 * @returns The new answer, or undefined to leave the route's own: the code was wrong, or the account has a password.
 */
export async function offerNewPassword(ctx: GenericEndpointContext, returned: unknown): Promise<object | undefined> {
    const { newSession } = ctx.context;

    if (!newSession || isAPIError(returned))
        return undefined;

    try {
        if (await ctx.context.internalAdapter.findCredentialAccount(newSession.user.id))
            return undefined;

        const passwordToken = randomBytes(24).toString('base64url');

        await ctx.context.internalAdapter.createVerificationValue({
            identifier: `reset-password:${passwordToken}`,
            value: newSession.user.id,
            expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000),
        });

        return await ctx.json({ ...(returned as object), passwordToken });
    } catch (err) {
        logger.error({ error: describeError(err) }, 'New password not offered');

        return undefined;
    }
}
