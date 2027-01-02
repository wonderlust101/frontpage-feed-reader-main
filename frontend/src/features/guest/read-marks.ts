// A guest's read state on this device: read and unread marks, plus "mark all" cut-offs per scope. Pure: the hook stores
// it in localStorage, and the counts are the API's numbers since each cut-off, corrected by the marks.

import { GUEST_WINDOW_DAYS, type FeedItemCount, type ItemCountsResponse } from '@frontpage/shared';
import type { ScopeIds } from '@/lib/query/keys';
import { parseScopeKey, scopeKey } from './guest-scope';

export const READ_MARKS_KEY = 'frontpage-guest-read-marks';

export interface ReadMark {
    isRead: boolean;
    feedId: string;
    categoryId: string;
    firstSeenAt: string;
}

export interface ReadMarks {
    version: 1;
    // ISO; the All Items cut-off.
    start: string;
    // 'c/<slug>' | 'f/<feedId>' → ISO.
    cutoffs: Record<string, string>;
    // Item id → mark.
    marks: Record<string, ReadMark>;
}

// What a mark needs from an article: ItemSummary has it.
export interface MarkableItem {
    id: string;
    firstSeenAt: string;
    feed: { id: string; categoryId: string | null };
}

export interface GuestFeedRef {
    id: string;
    categoryId: string | null;
}

const MINUTE_MS = 60_000;

const HOUR_MS = 60 * MINUTE_MS;

const WINDOW_MS = GUEST_WINDOW_DAYS * 24 * HOUR_MS;

const iso = (ms: number) => new Date(ms).toISOString();

const isTime = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

// A first visit counts the last 24 hours as new, from a whole hour so visitors share the counts' cache.
export function firstVisitState(now: Date): ReadMarks {
    return { version: 1, start: iso(Math.floor((now.getTime() - 24 * HOUR_MS) / HOUR_MS) * HOUR_MS), cutoffs: {}, marks: {} };
}

// What localStorage held, checked entry by entry and pruned to the window. Anything it can't read starts fresh; never throws.
export function parseReadMarks(raw: string | null, now: Date): ReadMarks {
    let parsed: unknown;

    try {
        parsed = raw ? JSON.parse(raw) : null;
    } catch {
        parsed = null;
    }

    if (!isRecord(parsed) || parsed.version !== 1 || !isTime(parsed.start) || !isRecord(parsed.cutoffs) || !isRecord(parsed.marks))
        return firstVisitState(now);

    const windowStart = now.getTime() - WINDOW_MS;
    const inWindow = (time: string) => Date.parse(time) >= windowStart;
    // Saved while the device's clock was days ahead: all that comes until then would count as read. Not one that is hours ahead,
    // which is the server's time on a device whose clock is slow (cutoffFor).
    const isToCome = (time: string) => Date.parse(time) > now.getTime() + 24 * HOUR_MS;

    const cutoffs = Object.entries(parsed.cutoffs).filter(
        (entry): entry is [string, string] => entry[0] !== 'all' && parseScopeKey(entry[0]) !== null && isTime(entry[1]) && inWindow(entry[1]) && !isToCome(entry[1]),
    );

    const marks = Object.entries(parsed.marks)
        .filter((entry): entry is [string, ReadMark] => isMark(entry[1]) && inWindow(entry[1].firstSeenAt))
        .map(([id, mark]) => [id, pickMark(mark)]);

    return {
        version: 1,
        start: isToCome(parsed.start) ? firstVisitState(now).start : parsed.start,
        cutoffs: Object.fromEntries(cutoffs),
        marks: Object.fromEntries(marks),
    };
}

function isMark(value: unknown): value is ReadMark {
    return isRecord(value) && typeof value.isRead === 'boolean' && typeof value.feedId === 'string' && typeof value.categoryId === 'string' &&
        isTime(value.firstSeenAt);
}

// Only the known fields, so stray ones never grow the stored value.
function pickMark({ isRead, feedId, categoryId, firstSeenAt }: ReadMark): ReadMark {
    return { isRead, feedId, categoryId, firstSeenAt };
}

// The latest of the start, the feed's category cut-off and its own.
export function effectiveCutoff(feed: GuestFeedRef, state: ReadMarks): string {
    const candidates = [state.start, state.cutoffs[`c/${feed.categoryId}`], state.cutoffs[`f/${feed.id}`]].filter((time): time is string => time !== undefined);

    return candidates.reduce((latest, time) => (Date.parse(time) > Date.parse(latest) ? time : latest));
}

// A mark decides; without one, an article first seen at or after its feed's cut-off is unread (the API counts the same way).
export function isUnread(item: MarkableItem, state: ReadMarks): boolean {
    const mark = Object.hasOwn(state.marks, item.id) ? state.marks[item.id] : undefined;

    if (mark)
        return !mark.isRead;

    return Date.parse(item.firstSeenAt) >= Date.parse(effectiveCutoff(item.feed, state));
}

// A neighbour carries no first-seen time, so only an unread mark calls it unread: a missing dot is less wrong than a false one.
export function isNeighbourRead(id: string, state: ReadMarks): boolean {
    return !Object.hasOwn(state.marks, id) || state.marks[id]!.isRead;
}

export function markItems(state: ReadMarks, items: readonly MarkableItem[], isRead: boolean): ReadMarks {
    const marks = { ...state.marks };

    for (const item of items)
        marks[item.id] = { isRead, feedId: item.feed.id, categoryId: item.feed.categoryId ?? '', firstSeenAt: item.firstSeenAt };

    return { ...state, marks };
}

// Cut-off at `at` floored to the minute, the cached `items` it misses marked read. `undo` gives back what this changed, and
// leaves what has changed since, here or in another tab.
export function markAll(
    state: ReadMarks,
    scope: ScopeIds,
    at: Date,
    feeds: readonly GuestFeedRef[],
    items: readonly MarkableItem[],
): { state: ReadMarks; undo: (now: ReadMarks) => ReadMarks } {
    const cutoff = Math.floor(at.getTime() / MINUTE_MS) * MINUTE_MS;
    const feedIds = new Set(feeds.filter((feed) => scope.kind === 'category' && feed.categoryId === scope.id).map((feed) => `f/${feed.id}`));
    const covers = (feedId: string, categoryId: string) => scope.kind === 'all' || (scope.kind === 'category' ? categoryId === scope.id : feedId === scope.id);
    // Seen between the cut-off and now: the API counts them for that `since`, so they need marks of their own.
    const gap = items.filter((item) => covers(item.feed.id, item.feed.categoryId ?? '') && Date.parse(item.firstSeenAt) >= cutoff);

    const isCovered = (mark: ReadMark) => covers(mark.feedId, mark.categoryId) && Date.parse(mark.firstSeenAt) < cutoff;
    const marks = Object.fromEntries(Object.entries(state.marks).filter(([, mark]) => !isCovered(mark)));

    const cutoffs = Object.fromEntries(Object.entries(state.cutoffs).filter(([key]) => scope.kind !== 'all' && !feedIds.has(key)));

    if (scope.kind !== 'all')
        cutoffs[scopeKey(scope)] = iso(cutoff);

    const next = markItems({ version: 1, start: scope.kind === 'all' ? iso(cutoff) : state.start, cutoffs, marks }, gap, true);

    return {
        state: next,
        undo: (now) => ({
            version: 1,
            start: now.start === next.start ? state.start : now.start,
            cutoffs: withChangesSince(state.cutoffs, next.cutoffs, now.cutoffs),
            marks: withChangesSince(state.marks, next.marks, now.marks),
        }),
    };
}

// `before`, with what differs between `after` and `now` laid over it. Compared as stored: another tab's are other objects.
function withChangesSince<T>(before: Record<string, T>, after: Record<string, T>, now: Record<string, T>): Record<string, T> {
    const result = { ...before };

    for (const key of Object.keys({ ...after, ...now })) {
        if (JSON.stringify(now[key]) === JSON.stringify(after[key]))
            continue;

        if (now[key] === undefined)
            delete result[key];
        else
            result[key] = now[key];
    }

    return result;
}

const floorToMinute = (time: string) => iso(Math.floor(Date.parse(time) / MINUTE_MS) * MINUTE_MS);

// Every `since` a feed's cut-off can be, floored to the minute as the API reads it: one counts call each, usually one.
export function countsSinces(state: ReadMarks): string[] {
    const start = Date.parse(state.start);
    const later = Object.values(state.cutoffs).filter((time) => Date.parse(time) > start);

    return [...new Set([state.start, ...later].map(floorToMinute))].sort();
}

// Unread per feed (its cut-off's answer, less read marks after, plus unread marks before); null while an answer is missing.
export function guestUnread(countsBySince: Readonly<Record<string, ItemCountsResponse>>, state: ReadMarks, now: Date): ItemCountsResponse | null {
    const base = countsBySince[floorToMinute(state.start)];

    if (!base)
        return null;

    const windowStart = now.getTime() - WINDOW_MS;
    const marks = Object.values(state.marks).filter((mark) => Date.parse(mark.firstSeenAt) >= windowStart);
    const feeds: FeedItemCount[] = [];

    for (const feed of base.feeds) {
        const cutoff = Date.parse(effectiveCutoff({ id: feed.feedId, categoryId: feed.categoryId }, state));
        const answer = countsBySince[floorToMinute(iso(cutoff))]?.feeds.find((entry) => entry.feedId === feed.feedId);

        if (!answer)
            return null;

        const readAfter = marks.filter((mark) => mark.feedId === feed.feedId && mark.isRead && Date.parse(mark.firstSeenAt) >= cutoff).length;
        const unreadBefore = marks.filter((mark) => mark.feedId === feed.feedId && !mark.isRead && Date.parse(mark.firstSeenAt) < cutoff).length;

        // Clamped: a mark on an article the API's window leaves out (an old publish date) would otherwise count.
        feeds.push({ ...feed, unread: Math.min(Math.max(answer.unread - readAfter + unreadBefore, 0), feed.items) });
    }

    const unreadIn = (categoryId: string | null) => feeds.reduce((sum, feed) => sum + (feed.categoryId === categoryId ? feed.unread : 0), 0);

    return {
        total: { items: base.total.items, unread: feeds.reduce((sum, feed) => sum + feed.unread, 0) },
        categories: base.categories.map((category) => ({ ...category, unread: unreadIn(category.categoryId) })),
        feeds,
    };
}
