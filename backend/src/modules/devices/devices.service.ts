import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';
import type { Device } from '@frontpage/shared';
import type { Database } from '../../db';
import { NotFoundError } from '../../errors';
import { sessions } from '../auth/auth.schema';
import { describeDevice } from './devices.name';

/**
 * The browsers a reader is signed in on: one per session that hasn't expired.
 *
 * @remarks Never selects the token: whoever has it is signed in as this reader. `lastActiveAt` is when Better Auth last
 * renewed the session, which it does at most once a day.
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param currentId - The session this request came with.
 * @returns Their devices, this one first, then the most recently active.
 */
export async function listDevices(db: Database, userId: string, currentId: string): Promise<Device[]> {
    const rows = await db
        .select({ id: sessions.id, userAgent: sessions.userAgent, ipAddress: sessions.ipAddress, updatedAt: sessions.updatedAt })
        .from(sessions)
        .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, sql`now()`)))
        .orderBy(desc(eq(sessions.id, currentId)), desc(sessions.updatedAt), sessions.id);

    return rows.map(({ id, userAgent, ipAddress, updatedAt }) => ({
        id,
        ...describeDevice(userAgent),
        ipAddress: ipAddress && shortenAddress(ipAddress),
        lastActiveAt: updatedAt.toISOString(),
        isCurrent: id === currentId,
    }));
}

/**
 * Signs one of the reader's other devices out.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param currentId - The session this request came with; signing that one out is Sign Out's job, which also clears its cookie.
 * @param id - The device to sign out.
 * @throws {NotFoundError} `device_not_found` (404) when it isn't another device of theirs: the same answer whether it is
 * someone else's, this one or already gone, so ids can't be probed.
 */
export async function signOutDevice(db: Database, userId: string, currentId: string, id: string): Promise<void> {
    const deleted = await db.delete(sessions).where(and(otherDevicesOf(userId, currentId), eq(sessions.id, id))).returning({ id: sessions.id });

    if (deleted.length === 0)
        throw new NotFoundError('device_not_found', 'Device not found');
}

/**
 * Signs every device out but the one asking.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param currentId - The session this request came with.
 */
export async function signOutOtherDevices(db: Database, userId: string, currentId: string): Promise<void> {
    await db.delete(sessions).where(otherDevicesOf(userId, currentId));
}

/**
 * The condition every delete here has, so the database itself checks whose device it is.
 *
 * @param userId - The signed-in reader.
 * @param currentId - The session this request came with.
 * @returns SQL that matches the reader's devices, except this one.
 */
function otherDevicesOf(userId: string, currentId: string) {
    return and(eq(sessions.userId, userId), ne(sessions.id, currentId));
}

/**
 * An IP address as people write it.
 *
 * @remarks Better Auth saves IPv6 addresses with every zero written out; the URL parser knows the short form.
 * @param address - The address as saved.
 * @returns An IPv6 address without its padding; anything else as it was.
 * @example
 * shortenAddress('2001:0db8:85a3:08d3:0000:0000:0000:0000') // '2001:db8:85a3:8d3::'
 */
function shortenAddress(address: string): string {
    const url = address.includes(':') ? URL.parse(`http://[${address}]`) : null;

    return url ? url.hostname.slice(1, -1) : address;
}
