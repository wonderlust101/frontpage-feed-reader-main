import { eq, inArray, like, or } from 'drizzle-orm';
import type { Database } from '../../db';
import { users, verifications } from './auth.schema';

/**
 * Deletes a reader and everything of theirs, all or nothing.
 *
 * @remarks Not left to Better Auth: it deletes in separate steps, so a failure leaves half an account, and it keeps their
 * unused codes and reset links. Every other table that points at `users` cascades.
 * @param database - Database to write.
 * @param reader - The reader to delete.
 * @returns Whether this call deleted them: false when another request already had.
 */
export async function deleteReader(database: Database, reader: { id: string; email: string }): Promise<boolean> {
    return database.transaction(async (tx) => {
        // None has a link to users: a reset link holds the reader's id, a code their email, and a code for a new address
        // both. We send the first kind and the codes for a new address; the library's open route can store the rest.
        const codes = ['email-verification', 'sign-in', 'forget-password'].map((kind) => `${kind}-otp-${reader.email}`);

        await tx.delete(verifications).where(
            or(
                eq(verifications.value, reader.id),
                inArray(verifications.identifier, codes),
                // An id is only letters and digits, so nothing in it is a wildcard.
                like(verifications.identifier, `change-email-otp-${reader.id}:%`),
            ),
        );

        const deleted = await tx.delete(users).where(eq(users.id, reader.id)).returning({ id: users.id });

        return deleted.length > 0;
    });
}
