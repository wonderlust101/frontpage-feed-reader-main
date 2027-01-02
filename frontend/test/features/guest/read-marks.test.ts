// The guest's device read state: parsing and pruning what localStorage holds, which articles are unread, mark all with
// its undo, and the unread counts worked out from the API's numbers and the marks.

import type { ItemCountsResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import {
    countsSinces,
    effectiveCutoff,
    firstVisitState,
    guestUnread,
    isUnread,
    markAll,
    markItems,
    parseReadMarks,
    type ReadMark,
    type ReadMarks,
} from '../../../src/features/guest/read-marks';

const NOW = new Date('2026-12-18T15:37:42.123Z');

const START = '2026-12-17T15:00:00.000Z';

// 30 days before NOW: the window's start.
const WINDOW_START = '2026-11-18T15:37:42.123Z';

const FEED_A = '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21';
const FEED_B = '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32';
const FEED_C = '2d8b3e1a-5c6f-4e4d-9b3a-9fac7d8e6a43';

const FEEDS = [
    { id: FEED_A, categoryId: 'world-news' },
    { id: FEED_B, categoryId: 'world-news' },
    { id: FEED_C, categoryId: 'science' },
];

function state(overrides: Partial<ReadMarks> = {}): ReadMarks {
    return { version: 1, start: START, cutoffs: {}, marks: {}, ...overrides };
}

function mark(feedId: string, firstSeenAt: string, isRead = true): ReadMark {
    return { isRead, feedId, categoryId: FEEDS.find((feed) => feed.id === feedId)?.categoryId ?? '', firstSeenAt };
}

function item(id: string, feedId: string, firstSeenAt: string) {
    return { id, firstSeenAt, feed: { id: feedId, slug: feedId, categoryId: FEEDS.find((feed) => feed.id === feedId)?.categoryId ?? null } };
}

// A counts answer with each feed's unread number; items are 100 per feed.
function counts(unread: Record<string, number>): ItemCountsResponse {
    const feeds = FEEDS.map((feed) => ({ feedId: feed.id, categoryId: feed.categoryId, items: 100, unread: unread[feed.id] ?? 0 }));
    const sum = (categoryId: string | null) => feeds.filter((feed) => categoryId === null || feed.categoryId === categoryId);
    const count = (list: typeof feeds) => ({ items: list.reduce((n, feed) => n + feed.items, 0), unread: list.reduce((n, feed) => n + feed.unread, 0) });

    return {
        total: count(sum(null)),
        categories: ['world-news', 'science', 'design'].map((categoryId) => ({ categoryId, ...count(sum(categoryId)) })),
        feeds,
    };
}

describe('firstVisitState', () => {
    test('starts 24 hours back, rounded down to the hour, with nothing marked', () => {
        expect(firstVisitState(NOW)).toEqual({ version: 1, start: START, cutoffs: {}, marks: {} });
        expect(firstVisitState(new Date('2026-12-18T15:00:00.000Z')).start).toBe('2026-12-17T15:00:00.000Z');
    });
});

const soon = (now: Date, minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();

describe('parseReadMarks', () => {
    test('reads a saved state back as it was', () => {
        const saved = state({ cutoffs: { 'c/world-news': '2026-12-18T10:01:00.000Z' }, marks: { i1: mark(FEED_A, '2026-12-18T09:00:00.000Z') } });

        expect(parseReadMarks(JSON.stringify(saved), NOW)).toEqual(saved);
    });

    test('starts fresh on nothing saved, broken JSON, another version or missing fields', () => {
        const fresh = firstVisitState(NOW);

        for (const raw of [null, '', '{', 'null', '[]', '"x"', '42', JSON.stringify({ ...state(), version: 2 }), JSON.stringify({ version: 1 }),
            JSON.stringify({ ...state(), start: 'yesterday' }), JSON.stringify({ ...state(), cutoffs: [] }), JSON.stringify({ ...state(), marks: null })])
            expect(parseReadMarks(raw, NOW)).toEqual(fresh);
    });

    // Saved while the device's clock was days ahead: everything would count as read until that day.
    test('a start or a cut-off days ahead is dropped, but not one from a clock that is hours off', () => {
        const ahead = JSON.stringify(state({ start: '2027-01-08T10:00:00.000Z', cutoffs: { 'c/world-news': '2027-01-08T10:00:00.000Z', 'c/science': soon(NOW, 120) } }));

        expect(parseReadMarks(ahead, NOW)).toEqual(state({ start: firstVisitState(NOW).start, cutoffs: { 'c/science': soon(NOW, 120) } }));

        const hoursOff = state({ start: soon(NOW, 120) });

        expect(parseReadMarks(JSON.stringify(hoursOff), NOW)).toEqual(hoursOff);
    });

    test('drops only the entries that are malformed', () => {
        const raw = JSON.stringify({
            ...state(),
            cutoffs: { 'c/world-news': '2026-12-18T10:01:00.000Z', 'c/knitting': '2026-12-18T10:01:00.000Z', all: '2026-12-18T10:01:00.000Z', [`f/${FEED_A}`]: 'soon', 'f/abc': '2026-12-18T10:01:00.000Z' },
            marks: {
                good: mark(FEED_A, '2026-12-18T09:00:00.000Z', false),
                noFeed: { isRead: true, categoryId: 'world-news', firstSeenAt: '2026-12-18T09:00:00.000Z' },
                badRead: { ...mark(FEED_A, '2026-12-18T09:00:00.000Z'), isRead: 'yes' },
                badDate: mark(FEED_A, 'whenever'),
                notObject: 3,
            },
        });

        expect(parseReadMarks(raw, NOW)).toEqual(state({ cutoffs: { 'c/world-news': '2026-12-18T10:01:00.000Z' }, marks: { good: mark(FEED_A, '2026-12-18T09:00:00.000Z', false) } }));
    });

    test('prunes marks and cut-offs older than the 30-day window, keeping the start', () => {
        const old = '2026-11-18T15:37:42.122Z';
        const raw = JSON.stringify(state({
            start: '2026-10-01T00:00:00.000Z',
            cutoffs: { 'c/world-news': old, 'c/science': WINDOW_START },
            marks: { gone: mark(FEED_A, old), kept: mark(FEED_A, WINDOW_START) },
        }));

        expect(parseReadMarks(raw, NOW)).toEqual(state({ start: '2026-10-01T00:00:00.000Z', cutoffs: { 'c/science': WINDOW_START }, marks: { kept: mark(FEED_A, WINDOW_START) } }));
    });

    test('never takes inherited keys from the saved object', () => {
        const raw = '{"version":1,"start":"2026-12-17T15:00:00.000Z","cutoffs":{"__proto__":"2026-12-18T10:00:00.000Z"},"marks":{"__proto__":{"isRead":true}}}';
        const parsed = parseReadMarks(raw, NOW);

        expect(Object.keys(parsed.cutoffs)).toEqual([]);
        expect(Object.keys(parsed.marks)).toEqual([]);
    });
});

describe('effectiveCutoff', () => {
    test('is the latest of the start, the category cut-off and the feed cut-off', () => {
        expect(effectiveCutoff(FEEDS[0]!, state())).toBe(START);
        expect(effectiveCutoff(FEEDS[0]!, state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' } }))).toBe('2026-12-18T10:00:00.000Z');
        expect(effectiveCutoff(FEEDS[0]!, state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z', [`f/${FEED_A}`]: '2026-12-18T11:00:00.000Z' } }))).toBe('2026-12-18T11:00:00.000Z');
        expect(effectiveCutoff(FEEDS[0]!, state({ cutoffs: { 'c/world-news': '2026-12-18T12:00:00.000Z', [`f/${FEED_A}`]: '2026-12-18T11:00:00.000Z' } }))).toBe('2026-12-18T12:00:00.000Z');
        expect(effectiveCutoff(FEEDS[0]!, state({ cutoffs: { 'c/world-news': '2026-12-17T10:00:00.000Z' } }))).toBe(START);
        expect(effectiveCutoff(FEEDS[2]!, state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' } }))).toBe(START);
    });
});

describe('isUnread', () => {
    test('an article first seen at or after the cut-off is unread, before it read', () => {
        expect(isUnread(item('i1', FEED_A, START), state())).toBe(true);
        expect(isUnread(item('i1', FEED_A, '2026-12-17T14:59:59.999Z'), state())).toBe(false);
    });

    test('a mark wins over the cut-off either way', () => {
        expect(isUnread(item('i1', FEED_A, '2026-12-18T09:00:00.000Z'), state({ marks: { i1: mark(FEED_A, '2026-12-18T09:00:00.000Z') } }))).toBe(false);
        expect(isUnread(item('i2', FEED_A, '2026-12-01T09:00:00.000Z'), state({ marks: { i2: mark(FEED_A, '2026-12-01T09:00:00.000Z', false) } }))).toBe(true);
    });

    test('follows a category cut-off', () => {
        const withCutoff = state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' } });

        expect(isUnread(item('i1', FEED_A, '2026-12-18T09:00:00.000Z'), withCutoff)).toBe(false);
        expect(isUnread(item('i1', FEED_C, '2026-12-18T09:00:00.000Z'), withCutoff)).toBe(true);
    });
});

describe('markItems', () => {
    test('saves a mark per article and leaves the old state alone', () => {
        const before = state();
        const after = markItems(before, [item('i1', FEED_A, '2026-12-18T09:00:00.000Z'), item('i2', FEED_C, '2026-12-18T09:30:00.000Z')], true);

        expect(after.marks).toEqual({ i1: mark(FEED_A, '2026-12-18T09:00:00.000Z'), i2: mark(FEED_C, '2026-12-18T09:30:00.000Z') });
        expect(before.marks).toEqual({});
        expect(markItems(after, [item('i1', FEED_A, '2026-12-18T09:00:00.000Z')], false).marks.i1).toEqual(mark(FEED_A, '2026-12-18T09:00:00.000Z', false));
    });
});

describe('markAll', () => {
    const marked = state({
        cutoffs: { [`f/${FEED_A}`]: '2026-12-18T08:00:00.000Z', [`f/${FEED_C}`]: '2026-12-18T08:00:00.000Z', 'c/science': '2026-12-18T07:00:00.000Z' },
        marks: {
            a: mark(FEED_A, '2026-12-18T09:00:00.000Z', false),
            b: mark(FEED_B, '2026-12-18T09:00:00.000Z'),
            c: mark(FEED_C, '2026-12-18T09:00:00.000Z', false),
            later: mark(FEED_A, '2026-12-18T15:38:00.000Z'),
        },
    });

    test('on a feed saves its cut-off rounded down to the minute and drops the marks it covers', () => {
        const { state: next } = markAll(marked, { kind: 'feed', id: FEED_A }, NOW, FEEDS, []);

        expect(next.cutoffs[`f/${FEED_A}`]).toBe('2026-12-18T15:37:00.000Z');
        expect(Object.keys(next.marks).sort()).toEqual(['b', 'c', 'later']);
        expect(next.start).toBe(START);
    });

    test('keeps a time already on the minute', () => {
        expect(markAll(state(), { kind: 'feed', id: FEED_A }, new Date('2026-12-18T15:38:00.000Z'), FEEDS, []).state.cutoffs).toEqual({ [`f/${FEED_A}`]: '2026-12-18T15:38:00.000Z' });
    });

    test('marks read the cached articles in the scope first seen in the minute before it, and leaves the rest', () => {
        const cached = [item('gap', FEED_A, '2026-12-18T15:37:20.000Z'), item('older', FEED_A, '2026-12-18T15:36:59.000Z'), item('other', FEED_C, '2026-12-18T15:37:30.000Z')];
        const { state: next } = markAll(state(), { kind: 'category', id: 'world-news' }, NOW, FEEDS, cached);

        expect(next.cutoffs).toEqual({ 'c/world-news': '2026-12-18T15:37:00.000Z' });
        expect(next.marks).toEqual({ gap: mark(FEED_A, '2026-12-18T15:37:20.000Z') });
        expect(isUnread(cached[0]!, next)).toBeFalse();
        expect(isUnread(cached[2]!, next)).toBeTrue();
    });

    test('a gap mark turns an unread mark in the scope read', () => {
        const unread = state({ marks: { gap: mark(FEED_A, '2026-12-18T15:37:20.000Z', false) } });
        const { state: next } = markAll(unread, { kind: 'feed', id: FEED_A }, NOW, FEEDS, [item('gap', FEED_A, '2026-12-18T15:37:20.000Z')]);

        expect(next.marks.gap?.isRead).toBeTrue();
    });

    test('on a category saves its cut-off and clears its feeds’ narrower ones', () => {
        const { state: next } = markAll(marked, { kind: 'category', id: 'world-news' }, NOW, FEEDS, []);

        expect(next.cutoffs).toEqual({ 'c/world-news': '2026-12-18T15:37:00.000Z', [`f/${FEED_C}`]: '2026-12-18T08:00:00.000Z', 'c/science': '2026-12-18T07:00:00.000Z' });
        expect(Object.keys(next.marks).sort()).toEqual(['c', 'later']);
    });

    test('on All Items moves the start and clears every narrower cut-off', () => {
        const { state: next } = markAll(marked, { kind: 'all' }, NOW, FEEDS, []);

        expect(next).toEqual(state({ start: '2026-12-18T15:37:00.000Z', marks: { later: mark(FEED_A, '2026-12-18T15:38:00.000Z') } }));
    });

    test('never saves a cut-off later than now, so counts never ask about the future', () => {
        const { state: next } = markAll(state(), { kind: 'all' }, NOW, FEEDS, []);

        expect(countsSinces(next).every((since) => Date.parse(since) <= NOW.getTime())).toBeTrue();
    });

    test.each([
        ['All Items', { kind: 'all' }],
        ['a category', { kind: 'category', id: 'world-news' }],
        ['a feed', { kind: 'feed', id: FEED_A }],
    ] as const)('undone, %s is as it was before', (_name, scope) => {
        const { state: next, undo } = markAll(marked, scope, NOW, FEEDS, [item('gap', FEED_A, '2026-12-18T15:37:20.000Z')]);

        expect(next).not.toEqual(marked);
        expect(undo(next)).toEqual(marked);
    });

    test('its undo leaves what changed since, in its list and in others', () => {
        const { state: next, undo } = markAll(marked, { kind: 'feed', id: FEED_A }, NOW, FEEDS, [item('gap', FEED_A, '2026-12-18T15:37:20.000Z')]);
        const since = markItems(markItems(next, [item('d', FEED_C, '2026-12-18T10:00:00.000Z'), item('b', FEED_B, '2026-12-18T09:00:00.000Z')], true), [item('gap', FEED_A, '2026-12-18T15:37:20.000Z')], false);

        expect(undo(since).marks).toEqual({
            ...marked.marks,
            d: mark(FEED_C, '2026-12-18T10:00:00.000Z'),
            gap: mark(FEED_A, '2026-12-18T15:37:20.000Z', false),
        });
        expect(undo(since).cutoffs).toEqual(marked.cutoffs);
    });

    test('its undo leaves a later mark of another list, or of everything, in place', () => {
        const { state: next, undo } = markAll(marked, { kind: 'feed', id: FEED_A }, NOW, FEEDS, []);
        const later = new Date('2026-12-18T16:00:00.000Z');
        const science = markAll(next, { kind: 'category', id: 'science' }, later, FEEDS, []).state;

        expect(undo(science).cutoffs).toEqual({ [`f/${FEED_A}`]: '2026-12-18T08:00:00.000Z', 'c/science': '2026-12-18T16:00:00.000Z' });
        expect(undo(science).marks).not.toHaveProperty('c');
        expect(undo(markAll(next, { kind: 'all' }, later, FEEDS, []).state).start).toBe('2026-12-18T16:00:00.000Z');
    });
});

describe('countsSinces', () => {
    test('is the start alone with no cut-offs', () => {
        expect(countsSinces(state())).toEqual([START]);
    });

    test('adds each distinct cut-off after the start, floored to the minute, in order', () => {
        const withCutoffs = state({
            cutoffs: {
                'c/world-news': '2026-12-18T10:00:00.000Z',
                [`f/${FEED_C}`]: '2026-12-18T09:00:30.000Z',
                [`f/${FEED_A}`]: '2026-12-18T10:00:00.000Z',
                'c/science': '2026-12-16T10:00:00.000Z',
            },
        });

        expect(countsSinces(withCutoffs)).toEqual([START, '2026-12-18T09:00:00.000Z', '2026-12-18T10:00:00.000Z']);
    });
});

describe('guestUnread', () => {
    test('with no marks is the API answer for the start', () => {
        const answer = counts({ [FEED_A]: 5, [FEED_B]: 3, [FEED_C]: 2 });

        expect(guestUnread({ [START]: answer }, state(), NOW)).toEqual(answer);
    });

    test('takes off read marks after the cut-off, adds unread marks before it, ignores the rest', () => {
        const marks = state({
            marks: {
                readAfter: mark(FEED_A, '2026-12-18T09:00:00.000Z'),
                readBefore: mark(FEED_A, '2026-12-10T09:00:00.000Z'),
                unreadBefore: mark(FEED_C, '2026-12-10T09:00:00.000Z', false),
                unreadAfter: mark(FEED_C, '2026-12-18T09:00:00.000Z', false),
            },
        });
        const result = guestUnread({ [START]: counts({ [FEED_A]: 5, [FEED_B]: 3, [FEED_C]: 2 }) }, marks, NOW);

        expect(result?.feeds.map((feed) => feed.unread)).toEqual([4, 3, 3]);
        expect(result?.categories).toEqual([
            { categoryId: 'world-news', items: 200, unread: 7 },
            { categoryId: 'science', items: 100, unread: 3 },
            { categoryId: 'design', items: 0, unread: 0 },
        ]);
        expect(result?.total).toEqual({ items: 300, unread: 10 });
    });

    test('ignores marks outside the 30-day window', () => {
        const marks = state({ marks: { old: mark(FEED_C, '2026-11-01T00:00:00.000Z', false) } });

        expect(guestUnread({ [START]: counts({ [FEED_C]: 2 }) }, marks, NOW)?.feeds[2]?.unread).toBe(2);
    });

    test('reads each feed from the answer for its own cut-off', () => {
        const withCutoff = state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' }, marks: { m: mark(FEED_A, '2026-12-18T09:00:00.000Z', false) } });
        const result = guestUnread({ [START]: counts({ [FEED_A]: 9, [FEED_B]: 9, [FEED_C]: 4 }), '2026-12-18T10:00:00.000Z': counts({ [FEED_A]: 1, [FEED_B]: 0, [FEED_C]: 1 }) }, withCutoff, NOW);

        expect(result?.feeds.map((feed) => feed.unread)).toEqual([2, 0, 4]);
        expect(result?.total.unread).toBe(6);
    });

    test('after mark all on All Items, the narrower cut-offs are gone and one answer serves every feed', () => {
        const { state: next } = markAll(state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' } }), { kind: 'all' }, NOW, FEEDS, []);

        expect(countsSinces(next)).toEqual(['2026-12-18T15:37:00.000Z']);
        expect(guestUnread({ '2026-12-18T15:37:00.000Z': counts({}) }, next, NOW)?.total).toEqual({ items: 300, unread: 0 });
    });

    test('is null while an answer it needs is missing', () => {
        const withCutoff = state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' } });

        expect(guestUnread({ [START]: counts({}) }, withCutoff, NOW)).toBeNull();
        expect(guestUnread({}, state(), NOW)).toBeNull();
    });

    test('never goes below zero or above the items', () => {
        const marks = state({ marks: { a: mark(FEED_A, '2026-12-18T09:00:00.000Z'), b: mark(FEED_A, '2026-12-18T09:10:00.000Z') } });

        expect(guestUnread({ [START]: counts({ [FEED_A]: 1 }) }, marks, NOW)?.feeds[0]?.unread).toBe(0);

        // All 100 are unread since the cut-off, and one from before it was marked unread.
        const kept = state({ cutoffs: { 'c/world-news': '2026-12-18T10:00:00.000Z' }, marks: { a: mark(FEED_A, '2026-12-18T09:00:00.000Z', false) } });

        expect(guestUnread({ [START]: counts({}), '2026-12-18T10:00:00.000Z': counts({ [FEED_A]: 100 }) }, kept, NOW)?.feeds[0]?.unread).toBe(100);
    });
});
