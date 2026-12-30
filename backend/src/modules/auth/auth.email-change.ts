import { MAX_PASSWORD_LENGTH } from '@frontpage/shared';
import type { GenericEndpointContext } from 'better-auth';
import { APIError, getSessionFromCtx } from 'better-auth/api';
import { eq, like } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { verifications } from './auth.schema';

/** The answer for an address that has an account, whether it had one before the code was sent or got one since. */
export const EMAIL_IN_USE = { code: 'EMAIL_IN_USE', message: 'That email already has an account.' };

/**
 * Decides whether a signed-in reader may have a code sent to a new address. Better Auth on its own asks for no password,
 * and answers success for a taken address.
 *
 * @remarks The password goes first, so a wrong one learns nothing about the address. An address that isn't one is left to
 * the library, which answers INVALID_EMAIL.
 * @param ctx - The request to Better Auth's route, before the route runs.
 * @throws {APIError} UNAUTHORIZED (401) without a session.
 * @throws {APIError} CREDENTIAL_ACCOUNT_NOT_FOUND (400) when the account has no password.
 * @throws {APIError} INVALID_PASSWORD (400) when the password is missing or wrong.
 * @throws {APIError} EMAIL_UNCHANGED (400) for the address the reader already has.
 * @throws {APIError} EMAIL_IN_USE (400) for an address that has an account.
 */
export async function checkEmailChange(ctx: GenericEndpointContext): Promise<void> {
    const session = await getSessionFromCtx(ctx);

    // Not left to the library: it reads the session again, so a read that failed only here would skip the password.
    if (!session)
        throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Sign in to continue.' });

    const { newEmail, password } = (ctx.body ?? {}) as { newEmail?: unknown; password?: unknown };

    // Whoever confirmed their email in another browser and never chose one (auth.confirmation.ts): no password is right.
    if (!(await ctx.context.internalAdapter.findCredentialAccount(session.user.id)))
        throw new APIError('BAD_REQUEST', { code: 'CREDENTIAL_ACCOUNT_NOT_FOUND', message: 'This account has no password yet.' });

    if (!(await isPassword(ctx, session.user.id, password)))
        throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD', message: 'Enter your password.' });

    if (typeof newEmail !== 'string')
        return;

    if (newEmail.toLowerCase() === session.user.email.toLowerCase())
        throw new APIError('BAD_REQUEST', { code: 'EMAIL_UNCHANGED', message: 'That\'s already your email.' });

    // It looks the address up in small letters itself.
    if (await ctx.context.internalAdapter.findUserByEmail(newEmail))
        throw new APIError('BAD_REQUEST', EMAIL_IN_USE);
}

/**
 * Cancels a reader's unused reset links. They went to the old address, whose inbox could otherwise still take the account.
 *
 * @param database - Database to write.
 * @param readerId - The reader's id, which is what a reset link's row holds.
 */
export async function cancelResetLinks(database: Database | Transaction, readerId: string): Promise<void> {
    await database.delete(verifications).where(eq(verifications.value, readerId));
}

/**
 * Cancels a reader's unused codes for a new address. Asking for one takes the password, so one asked for with the old
 * password must not move the account once there is a new one.
 *
 * @param database - Database to write.
 * @param readerId - The reader's id, only letters and digits, so nothing in it is a wildcard.
 */
export async function cancelEmailCodes(database: Database, readerId: string): Promise<void> {
    await database.delete(verifications).where(like(verifications.identifier, `change-email-otp-${readerId}:%`));
}

/**
 * Whether this is the reader's password.
 *
 * @param ctx - The request, for the library's own way to compare.
 * @param readerId - The reader's id.
 * @param password - What was sent; anything. One too long to be a password is wrong without the slow hashing.
 * @returns True when it matches.
 */
export async function isPassword(ctx: GenericEndpointContext, readerId: string, password: unknown): Promise<boolean> {
    if (typeof password !== 'string' || password.length > MAX_PASSWORD_LENGTH)
        return false;

    const hash = (await ctx.context.internalAdapter.findCredentialAccount(readerId))?.password;

    if (!hash)
        return false;

    return ctx.context.password.verify({ hash, password });
}
