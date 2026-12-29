// How a read or unread change lands in the cached lists and articles before the server answers.

import type { ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import type { InfiniteData } from '@tanstack/react-query';
import { describe, expect, test } from 'bun:test';
import { isInScope, unreadShifts, withItemRead, withReadMarks, withScopeRead } from '../../../src/features/items/read-state';

function item(id: string, feedId: string, categoryId: string | null, isRead = false): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: feedId, title: feedId, slug: feedId, iconUrl: null, categoryId, health: 'active', language: null },
        title: id,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: '2026-12-01T00:00:00.000Z',
        firstSeenAt: '2026-12-01T00:00:00.000Z',
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead,
    };
}

const A = item('a', 'f1', 'c1');
const B = item('b', 'f2', null, true);
const C = item('c', 'f1', 'c1');

function pages(...lists: ItemSummary[][]): InfiniteData<ItemListResponse, string | null> {
    return { pages: lists.map((items) => ({ items, nextCursor: null, asOf: '2026-12-01T00:00:00.000Z', hasPictures: null })), pageParams: lists.map(() => null) };
}

describe('withReadMarks', () => {
    test('marks the given rows on every page, and leaves the others', () => {
        const next = withReadMarks(pages([A, B], [C]), new Set(['a', 'c']), true);

        expect(next.pages.flatMap((page) => page.items).map((entry) => entry.isRead)).toEqual([true, true, true]);
    });

    test('gives back the same object when nothing changes, so nothing redraws', () => {
        const data = pages([A, B]);

        expect(withReadMarks(data, new Set(['b']), true)).toBe(data);
        expect(withReadMarks(data, new Set(['nope']), false)).toBe(data);
    });
});

describe('withItemRead', () => {
    const response: ItemResponse = { item: { ...A, contentHtml: '', updatedAt: null, readingMinutes: 1 }, newer: null, older: null };

    test('marks the article when it is one of the ids', () => {
        expect(withItemRead(response, new Set(['a']), true).item.isRead).toBe(true);
    });

    test('gives back the same object otherwise', () => {
        expect(withItemRead(response, new Set(['b']), true)).toBe(response);
    });

    test('marks a neighbour too, so the Next card follows', () => {
        const withNext: ItemResponse = { ...response, older: { id: 'c', shortId: 'c', title: 'C', sortAt: '2026-12-01T00:00:00.000Z', isRead: false, feed: { id: 'f1', title: 'f1', slug: 'f1', iconUrl: null } } };

        expect(withItemRead(withNext, new Set(['c']), true).older?.isRead).toBe(true);
        expect(withItemRead(withNext, new Set(['c']), true).item).toBe(withNext.item);
    });
});

describe('isInScope', () => {
    test('All Items holds everything; a category its feeds (Uncategorized: none); a feed its own', () => {
        expect(isInScope(A, { kind: 'all' })).toBe(true);
        expect(isInScope(A, { kind: 'category', id: 'c1' })).toBe(true);
        expect(isInScope(A, { kind: 'category', id: 'uncategorized' })).toBe(false);
        expect(isInScope(B, { kind: 'category', id: 'uncategorized' })).toBe(true);
        expect(isInScope(A, { kind: 'feed', id: 'f1' })).toBe(true);
        expect(isInScope(A, { kind: 'feed', id: 'f2' })).toBe(false);
    });
});

describe('withScopeRead', () => {
    test('marks every row of the scope read, and only those', () => {
        const next = withScopeRead(pages([A, item('d', 'f2', null)]), { kind: 'category', id: 'c1' });

        expect(next.pages[0]?.items.map((entry) => entry.isRead)).toEqual([true, false]);
    });
});

describe('unreadShifts', () => {
    test('counts each feed whose rows change, with its category, and skips rows already in that state', () => {
        expect(unreadShifts([A, B, C], true)).toEqual([{ feedId: 'f1', categoryId: 'c1', by: -2 }]);
        expect(unreadShifts([A, B, C], false)).toEqual([{ feedId: 'f2', categoryId: null, by: 1 }]);
    });
});
