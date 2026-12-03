// Pins in the browser: new ones land after the last, as the server puts them, a selection's one button pins until
// everything is pinned, and a row dragged into Pinned lands where it was dropped.

import { describe, expect, test } from 'bun:test';
import { orderWithPinAt, pinAction, pinCountAfter, pinEntriesOf, pinErrorMessage, pinnedOrder, pinPlacements, type PinEntry } from '../../../src/features/pins/pins';

const ENTRIES: PinEntry[] = [
    { type: 'category', id: 'design', pinPosition: 4 },
    { type: 'feed', id: 'css', pinPosition: 1 },
    { type: 'feed', id: 'sidebar', pinPosition: null },
    { type: 'category', id: 'news', pinPosition: null },
];

describe('pinPlacements', () => {
    test('puts new pins after the last one, in the order given, and skips ones already pinned', () => {
        const targets = [
            { type: 'category', id: 'news' },
            { type: 'feed', id: 'css' },
            { type: 'feed', id: 'sidebar' },
        ] as const;

        expect(pinPlacements(ENTRIES, [...targets])).toEqual([
            { type: 'category', id: 'news', pinPosition: 5 },
            { type: 'feed', id: 'sidebar', pinPosition: 6 },
        ]);
    });

    test('the first pin takes position 0, and a category and a feed may share an id', () => {
        const entries: PinEntry[] = [{ type: 'category', id: 'x', pinPosition: null }];

        expect(pinPlacements(entries, [{ type: 'feed', id: 'x' }])).toEqual([{ type: 'feed', id: 'x', pinPosition: 0 }]);
    });

    test('counts what would be pinned after, without counting repeats', () => {
        expect(pinCountAfter(ENTRIES, [{ type: 'feed', id: 'css' }, { type: 'feed', id: 'sidebar' }])).toBe(3);
    });
});

describe('pinnedOrder', () => {
    test('lists only the pinned, lowest first, a category before a feed at the same place', () => {
        const entries: PinEntry[] = [...ENTRIES, { type: 'feed', id: 'tie', pinPosition: 4 }];

        expect(pinnedOrder(entries).map((entry) => `${entry.type}:${entry.id}`)).toEqual(['feed:css', 'category:design', 'feed:tie']);
    });
});

describe('pinAction', () => {
    test('Pin while any of them is unpinned, Unpin once all are, and Pin for nothing', () => {
        expect(pinAction(ENTRIES.slice(0, 3))).toBe('pin');
        expect(pinAction(ENTRIES.slice(0, 2))).toBe('unpin');
        expect(pinAction([])).toBe('pin');
    });
});

describe('pinErrorMessage', () => {
    test('explains the limit and a pin deleted elsewhere', () => {
        expect(pinErrorMessage({ status: 409, code: 'pin_limit_reached', retryable: false })).toContain('full at 50');
        expect(pinErrorMessage({ status: 404, code: 'not_found', retryable: false })).toContain('deleted');
        expect(pinErrorMessage({ status: 0, retryable: true, offline: true })).toContain("You're offline");
    });
});

describe('orderWithPinAt', () => {
    test('a new pin lands at the place it was dropped, or last past the end', () => {
        expect(orderWithPinAt(['a', 'b', 'c'], 'x', 0)).toEqual(['x', 'a', 'b', 'c']);
        expect(orderWithPinAt(['a', 'b', 'c'], 'x', 2)).toEqual(['a', 'b', 'x', 'c']);
        expect(orderWithPinAt(['a', 'b', 'c'], 'x', 9)).toEqual(['a', 'b', 'c', 'x']);
    });

    test('a key already pinned moves, its own place not counted', () => {
        expect(orderWithPinAt(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'a', 'c']);
        expect(orderWithPinAt(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
        expect(orderWithPinAt(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'b', 'c']);
    });
});

describe('pinEntriesOf', () => {
    test('lists the categories, then the feeds, each with its pin place', () => {
        expect(pinEntriesOf([{ id: 'a', pinPosition: 1 }], [{ id: 's', pinPosition: null }])).toEqual([
            { type: 'category', id: 'a', pinPosition: 1 },
            { type: 'feed', id: 's', pinPosition: null },
        ]);
    });
});
