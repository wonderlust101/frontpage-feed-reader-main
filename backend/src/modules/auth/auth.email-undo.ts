import { createHash, randomBytes } from 'node:crypto';
import { EMAIL_UNDO_DAYS, OLD_EMAIL_DAYS, RESET_TOKEN_MINUTES, type EmailUndoResponse } from '@frontpage/shared';
import { APIError } from 'better-auth/api';
import { and, eq, gt, like, ne, or, type SQL } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { ConflictError, NotFoundError } from '../../errors';
import { deleteReader } from './auth.deletion';
import { cancelResetLinks } from './auth.email-change';
import { accounts, sessions, users, verifications } from './auth.schema';

interface Holder { id: string; email: string }

const PREFIX = 'undo-email-change-';
const TOKEN_BYTES = 24;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * Moves an account to another address, and remembers the one it leaves for {@link OLD_EMAIL_DAYS} days, so that address can
 * take the account back.
 *
 * @remarks An older address always wins over a newer one. Coming back to an address that is remembered forgets every newer
 * one, and the one it leaves isn't remembered: whoever put the account right must not be undone from an inbox it was only
 * moved to. All in one step with the switch, on a locked account, so a request that was on its way while the account was
 * taken back changes nothing.
 * @param database - Database to write.
 * @param session - The session that asks, as it was read when the request came in.
 * @param newEmail - The confirmed address to move to.
 * @throws {APIError} UNAUTHORIZED (401) when that session has ended since, or the account has another address by now.
 */
export async function moveEmail(database: Database, session: { id: string; user: Holder }, newEmail: string): Promise<void> {
    const { id, email } = session.user;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OLD_EMAIL_DAYS * DAY_MS);

    await database.transaction(async (tx) => {
        const current = await lockAccount(tx, id);
        const [live] = await tx.select({ id: sessions.id }).from(sessions).where(eq(sessions.id, session.id));

        if (current !== email || !live)
            throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Sign in to continue.' });

        // One that is over its time is gone by now: Better Auth cleared those as it looked up the code.
        const [returning] = await tx
            .select({ leftAt: verifications.createdAt })
            .from(verifications)
            .where(eq(verifications.identifier, identifierOf({ id, email: newEmail })));

        if (returning) {
            await tx.delete(verifications).where(and(addressesOf(id), gt(verifications.createdAt, returning.leftAt)));
        } else {
            // One that is remembered already keeps its place in the order.
            const kept = await tx
                .update(verifications)
                .set({ expiresAt })
                .where(eq(verifications.identifier, identifierOf(session.user)))
                .returning({ id: verifications.id });

            // No token has this for its hash, so it opens nothing until createUndoToken fills it in.
            if (kept.length === 0)
                await tx.insert(verifications).values({
                    id: crypto.randomUUID(),
                    identifier: identifierOf(session.user),
                    value: 'reserved',
                    expiresAt,
                    createdAt: now,
                    updatedAt: now,
                });
        }

        await tx.update(users).set({ email: newEmail, emailVerified: true, updatedAt: now }).where(eq(users.id, id));
        // Those went to the old inbox. One asked for from here on is never sent (hasEmail).
        await cancelResetLinks(tx, id);
    });
}

/**
 * Makes the token for the link in the email to the address an account just left. An earlier link to the same address stops
 * working.
 *
 * @param database - Database to write.
 * @param reader - The reader, with the address they left.
 * @returns The token, of which only a hash is stored; null when that address isn't remembered ({@link moveEmail}).
 */
export async function createUndoToken(database: Database, reader: Holder): Promise<string | null> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const remembered = await database
        .update(verifications)
        .set({ value: hashOf(token), updatedAt: new Date() })
        .where(eq(verifications.identifier, identifierOf(reader)))
        .returning({ id: verifications.id });

    return remembered.length > 0 ? token : null;
}

/**
 * Gives an account back to an address it left: the address returns, confirmed, and every way in that somebody else may have
 * goes (sessions, the password, reset links, codes, the addresses after it). All or nothing.
 *
 * @remarks The account is locked first. What else changes it either finished before, and is undone here, or waits, and then
 * finds its session or its reset link gone ({@link moveEmail}, {@link hasEmail}, `endOutdatedSession`).
 * @param database - Database to write.
 * @param token - The token from the link.
 * @param deletesNewAccount - Whether an unconfirmed account started with the address since may go. A confirmed one never
 * does. Whoever has the link has the inbox, so nobody can block the way back by starting one.
 * @returns The address, and what a reset link carries, to choose a password with straight away.
 * @throws {NotFoundError} `undo_link_invalid` (404) for a link that is unknown, used or over {@link EMAIL_UNDO_DAYS} days old.
 * @throws {ConflictError} `old_email_taken` (409) when a confirmed account has the address now, `old_email_started` (409) when
 * an unconfirmed one has. The link keeps working.
 */
export async function undoEmailChange(database: Database, token: string, deletesNewAccount: boolean): Promise<EmailUndoResponse> {
    const isLink = and(
        eq(verifications.value, hashOf(token)),
        like(verifications.identifier, `${PREFIX}%`),
        gt(verifications.updatedAt, new Date(Date.now() - EMAIL_UNDO_DAYS * DAY_MS)),
    );

    return database.transaction(async (tx) => {
        const [found] = await tx.select({ identifier: verifications.identifier }).from(verifications).where(isLink);
        const { id, email } = readIdentifier(found?.identifier ?? PREFIX);

        await lockAccount(tx, id);

        // Of two presses at once, the second waited for the lock, and finds nothing here.
        const [link] = await tx.delete(verifications).where(isLink).returning({ leftAt: verifications.createdAt });

        if (!link)
            throw new NotFoundError('undo_link_invalid', 'This link has expired or was used already.');

        await makeWay(tx, { id, email }, deletesNewAccount);
        await cancelResetLinks(tx, id);
        await tx.delete(verifications).where(
            or(like(verifications.identifier, `change-email-otp-${id}:%`), and(addressesOf(id), gt(verifications.createdAt, link.leftAt))),
        );
        await tx.delete(accounts).where(eq(accounts.userId, id));
        await tx.delete(sessions).where(eq(sessions.userId, id));
        await tx.update(users).set({ email, emailVerified: true, updatedAt: new Date() }).where(eq(users.id, id));

        const passwordToken = randomBytes(TOKEN_BYTES).toString('base64url');

        // As Better Auth stores a reset link's.
        await tx.insert(verifications).values({
            id: crypto.randomUUID(),
            identifier: `reset-password:${passwordToken}`,
            value: id,
            expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * MINUTE_MS),
        });

        return { email, passwordToken };
    });
}

/**
 * Whether an account still has the address it was found by. Waits for a take-back that is under way.
 *
 * @param database - Database to read.
 * @param reader - The reader as they were found.
 * @returns False once the account has another address, or is gone.
 */
export async function hasEmail(database: Database, { id, email }: Holder): Promise<boolean> {
    const found = await database.select({ id: users.id }).from(users).where(and(eq(users.id, id), eq(users.email, email))).for('share');

    return found.length > 0;
}

/**
 * Locks an account until the transaction ends. Whatever locks more than the account locks it first.
 *
 * @param tx - The transaction.
 * @param id - The reader's id.
 * @returns The account's address now, or undefined when there is no such account.
 */
async function lockAccount(tx: Transaction, id: string): Promise<string | undefined> {
    const [account] = await tx.select({ email: users.email }).from(users).where(eq(users.id, id)).for('update');

    return account?.email;
}

/**
 * Frees an address for the account that takes it back.
 *
 * @param tx - The transaction.
 * @param reader - The reader who takes it, and the address.
 * @param mayDelete - Whether an unconfirmed account that has it may go.
 * @throws {ConflictError} As {@link undoEmailChange}.
 */
async function makeWay(tx: Transaction, { id, email }: Holder, mayDelete: boolean): Promise<void> {
    const [other] = await tx
        .select({ id: users.id, email: users.email, emailVerified: users.emailVerified })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, id)))
        // Locked, so it still has the address when it goes: one that is moving away is waited for, and left alone.
        .for('update');

    if (!other)
        return;

    if (other.emailVerified)
        throw new ConflictError('old_email_taken', 'Another account has this email now.');

    if (!mayDelete)
        throw new ConflictError('old_email_started', 'An unconfirmed account has this email now, and would be deleted.');

    await deleteReader(tx, other);
}

/**
 * Picks out the rows of the addresses a reader's account has left.
 *
 * @param id - The reader's id, only letters and digits, so nothing in it is a wildcard.
 * @returns The condition.
 */
function addressesOf(id: string): SQL {
    return like(verifications.identifier, `${PREFIX}${id}:%`);
}

/**
 * The row that remembers an address.
 *
 * @param holder - The reader's id and that address.
 * @returns Its identifier.
 */
function identifierOf({ id, email }: Holder): string {
    return `${PREFIX}${id}:${email}`;
}

/**
 * Reads {@link identifierOf} back.
 *
 * @param identifier - The identifier.
 * @returns The reader's id and the address. An id has no colon, so the first one ends it.
 */
function readIdentifier(identifier: string): Holder {
    const [id = '', ...address] = identifier.slice(PREFIX.length).split(':');

    return { id, email: address.join(':') };
}

/**
 * What is stored of a token. Plain SHA-256 is enough: the token is 192 random bits, so there is nothing to guess.
 *
 * @param token - The token.
 * @returns Its hash, in hex.
 */
function hashOf(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}
