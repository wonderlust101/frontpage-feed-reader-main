import type { GenericEndpointContext } from 'better-auth';
import { APIError } from 'better-auth/api';
import { and, eq, ne } from 'drizzle-orm';
import { logger } from '../../config/logger';
import type { Database } from '../../db';
import { describeError } from '../../lib/error-code';
import { isPassword } from './auth.email-change';
import { accounts, sessions } from './auth.schema';

// Checking a password takes a moment, on purpose. What happens when it is changed in that moment is settled here.

// The routes that check a password and then start a session.
const PASSWORD_PATHS = ['/sign-in/email', '/change-password'];
// Longer than any sign-in takes: a password older than this is the one that was checked.
const RECENT_CHANGE_MS = 60_000;

/**
 * Saves the new password of a reader who changes it in Settings, but only over the one they gave: a reset that was faster
 * keeps its password.
 *
 * @param database - Database to write.
 * @param ctx - The request to /change-password, about to save.
 * @param newHash - The new password, hashed.
 * @throws {APIError} INVALID_PASSWORD (400) when the password they gave isn't theirs any more.
 */
export async function replacePassword(database: Database, ctx: GenericEndpointContext, newHash: string): Promise<void> {
    const readerId = ctx.context.session?.user.id ?? '';
    const current = (await ctx.context.internalAdapter.findCredentialAccount(readerId))?.password;
    const isGiven = await isPassword(ctx, readerId, ctx.body?.currentPassword);
    const replaced = current && isGiven
        ? await database
                .update(accounts)
                .set({ password: newHash, updatedAt: new Date() })
                .where(and(eq(accounts.userId, readerId), eq(accounts.password, current)))
                .returning({ id: accounts.id })
        : [];

    if (replaced.length === 0)
        throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD', message: 'Invalid password' });
}

/**
 * Refuses a new session whose password stopped working before the session was stored: it was changed meanwhile, or the account
 * was taken back (auth.email-undo.ts) and has none until its owner chooses one. A change in Settings starts a session too, for
 * the password it has just saved.
 *
 * @remarks After the route, not before it: the session is stored by now, so a change that comes later ends it
 * ({@link endOtherSessions}). The password is checked twice only just after a change: that is slow on purpose.
 * @param ctx - The request, after its route ran.
 * @throws {APIError} INVALID_EMAIL_OR_PASSWORD (401), as for any wrong password.
 */
export async function endOutdatedSession(ctx: GenericEndpointContext): Promise<void> {
    const session = PASSWORD_PATHS.includes(ctx.path) && ctx.context.newSession?.session;

    if (!session)
        return;

    const account = await ctx.context.internalAdapter.findCredentialAccount(session.userId);
    const mayBeOutdated = account && Date.now() - account.updatedAt.getTime() < RECENT_CHANGE_MS;
    const password: unknown = ctx.path === '/change-password' ? ctx.body?.newPassword : ctx.body?.password;

    if (account && (!mayBeOutdated || (await isPassword(ctx, session.userId, password))))
        return;

    await ctx.context.internalAdapter.deleteSession(session.token);

    throw new APIError('UNAUTHORIZED', { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' });
}

/**
 * Takes every way into an account away: its password and its sessions.
 *
 * @param database - Database to write.
 * @param readerId - The reader's id.
 */
export async function endAccess(database: Database, readerId: string): Promise<void> {
    await database.transaction(async (tx) => {
        await tx.delete(accounts).where(eq(accounts.userId, readerId));
        await tx.delete(sessions).where(eq(sessions.userId, readerId));
    });
}

/**
 * Signs a reader out again once their new password is saved. Better Auth does it just before, so a sign-in with the old
 * password could come in between.
 *
 * @remarks The password has changed by now, so a failure is logged: it must not say otherwise.
 * @param database - Database to write.
 * @param readerId - The reader's id.
 * @param keptToken - The session of the browser that changed the password; none after a reset, which signs everyone out.
 */
export async function endOtherSessions(database: Database, readerId: string, keptToken = ''): Promise<void> {
    try {
        await database.delete(sessions).where(and(eq(sessions.userId, readerId), ne(sessions.token, keptToken)));
    } catch (err) {
        logger.error({ error: describeError(err) }, 'Other sessions not ended');
    }
}
