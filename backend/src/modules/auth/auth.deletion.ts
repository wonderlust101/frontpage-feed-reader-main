import { APIError } from 'better-auth/api';
import { eq, inArray, like, or } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { users, verifications } from './auth.schema';

/**
 * Deletes a reader and everything of theirs, all or nothing.
 *
 * @remarks Not left to Better Auth: it deletes in separate steps, so a failure leaves half an account, and it keeps their
 * unused codes and links. Every other table that points at `users` cascades.
 * @param database - Database to write.
 * @param reader - The reader to delete, as they were when it was asked for.
 * @returns Whether this call deleted them: false when another request already had.
 * @throws {APIError} UNAUTHORIZED (401) when the account has another address by now: an older one took it back.
 */
export async function deleteReader(database: Database | Transaction, reader: { id: string; email: string }): Promise<boolean> {
    return database.transaction(async (tx) => {
        // First, as whatever else locks an account's rows does (auth.email-undo.ts), so the two can't deadlock.
        const [current] = await tx.select({ email: users.email }).from(users).where(eq(users.id, reader.id)).for('update');

        if (current && current.email !== reader.email)
            throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Sign in to continue.' });

        // None has a link to users: a reset link holds the reader's id, a code their email, and a code for a new address or
        // the way back to an old one both. The library's open route can store codes of a kind we never send.
        const codes = ['email-verification', 'sign-in', 'forget-password'].map((kind) => `${kind}-otp-${reader.email}`);

        await tx.delete(verifications).where(
            or(
                eq(verifications.value, reader.id),
                inArray(verifications.identifier, codes),
                // An id is only letters and digits, so nothing in it is a wildcard.
                like(verifications.identifier, `change-email-otp-${reader.id}:%`),
                like(verifications.identifier, `undo-email-change-${reader.id}:%`),
            ),
        );

        const deleted = await tx.delete(users).where(eq(users.id, reader.id)).returning({ id: users.id });

        return deleted.length > 0;
    });
}
