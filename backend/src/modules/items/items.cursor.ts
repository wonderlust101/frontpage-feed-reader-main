import { uuid } from '@frontpage/shared/requests';
import { z } from 'zod';
import type { ItemCursor } from './items.types';

const SEPARATOR = '|';
const MAX_CURSOR_LENGTH = 200;
const SORT_AT_PATTERN = /^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const MILLISECOND_ISO_LENGTH = 23;

const cursorParts = z.tuple([z.enum(['newest', 'oldest']), z.string().refine(isRealTime), uuid]);

/**
 * The cursor for the page after an item: "order|sortAt|id" in URL-safe base64.
 *
 * @param cursor - The list's order, and the last item's sort time (Postgres text with microseconds, since a JS Date
 * would round them and skip items that share a millisecond) and id.
 * @returns The cursor string.
 */
export function encodeCursor(cursor: ItemCursor): string {
    return Buffer.from([cursor.order, cursor.sortAt, cursor.id].join(SEPARATOR)).toString('base64url');
}

/**
 * Reads a cursor from the query string. A tampered cursor becomes a 400 in the caller, never a Postgres error.
 *
 * @param value - The `cursor` parameter.
 * @returns The cursor, or null when it isn't one {@link encodeCursor} made: wrong shape, unknown order, an impossible
 * time (Feb 30) or a bad id.
 */
export function decodeCursor(value: string): ItemCursor | null {
    if (value.length > MAX_CURSOR_LENGTH)
        return null;

    const parts = cursorParts.safeParse(Buffer.from(value, 'base64url').toString('utf8').split(SEPARATOR));

    if (!parts.success)
        return null;

    const [order, sortAt, id] = parts.data;

    return { order, sortAt, id };
}

/**
 * Whether a sort time is real. Date rolls impossible dates over (Feb 30 becomes Mar 2), so a real time is one whose
 * millisecond part comes back unchanged.
 *
 * @param sortAt - The time as microsecond UTC text.
 * @returns True for a well-formed time that exists.
 */
function isRealTime(sortAt: string): boolean {
    const millisecondTime = `${sortAt.slice(0, MILLISECOND_ISO_LENGTH)}Z`;
    const date = new Date(millisecondTime);

    return SORT_AT_PATTERN.test(sortAt) && !Number.isNaN(date.getTime()) && date.toISOString() === millisecondTime;
}
