import { eq, inArray, or } from 'drizzle-orm';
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
        // Neither has a link to users: a reset link holds the reader's id, a code their email. We only use the first kind of
        // code, but the library's open route stores all three.
        const codes = ['email-verification', 'sign-in', 'forget-password'].map((kind) => `${kind}-otp-${reader.email}`);

        await tx.delete(verifications).where(or(eq(verifications.value, reader.id), inArray(verifications.identifier, codes)));

        const deleted = await tx.delete(users).where(eq(users.id, reader.id)).returning({ id: users.id });

        return deleted.length > 0;
    });
}
