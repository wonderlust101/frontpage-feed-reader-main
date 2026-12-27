// What a list is missing: which articles of a later read of it are new, how they join it, and the words for them.

import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { newArticles, newArticlesSpoken, withNewArticles } from '../../../src/features/items/new-articles';

const AS_OF = '2026-12-27T14:00:00.000Z';
const BEFORE = '2026-12-27T13:00:00.000Z';
const AFTER = '2026-12-27T14:10:00.000Z';

function item(id: string, firstSeenAt: string, isRead = false): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: 'f-css', slug: 'css-tricks', title: 'CSS-Tricks', iconUrl: null, categoryId: 'design', health: 'active' },
        title: `Article ${id}`,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: firstSeenAt,
        sortAt: firstSeenAt,
        firstSeenAt,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead,
    };
}

function page(items: ItemSummary[], nextCursor: string | null = null, asOf = AS_OF): ItemListResponse {
    return { items, nextCursor, asOf, hasPictures: null };
}

// The list's first page, read later.
function look(items: ItemSummary[], nextCursor: string | null = null) {
    return page(items, nextCursor, '2026-12-27T14:15:00.000Z');
}

function list(...pages: ItemListResponse[]) {
    return { pages, pageParams: pages.map((_, index) => (index === 0 ? null : `c${index}`)) };
}

describe('newArticles', () => {
    test('counts unread articles first seen after the list was read', () => {
        const later = look([item('n2', AFTER), item('n1', AFTER), item('a', BEFORE)]);

        expect(newArticles(list(page([item('a', BEFORE)])), later)).toEqual({ count: 2, hasMore: false });
    });

    test('nothing new is null', () => {
        expect(newArticles(list(page([item('a', BEFORE)])), look([item('a', BEFORE)]))).toBeNull();
    });

    test('leaves out one already in the list, on any loaded page', () => {
        const shown = list(page([item('a', BEFORE)], 'c1'), page([item('late', AFTER)]));

        expect(newArticles(shown, look([item('late', AFTER), item('a', BEFORE)]))).toBeNull();
    });

    test('leaves out one already read on another device', () => {
        expect(newArticles(list(page([])), look([item('n1', AFTER, true)]))).toBeNull();
    });

    // The Unread filter: rows read here left the server's page, so older unread ones took their place.
    test('leaves out older unread articles that moved up', () => {
        expect(newArticles(list(page([item('a', BEFORE, true)])), look([item('older', BEFORE)]))).toBeNull();
    });

    test('counts one whose saving began 5 s before the list was read', () => {
        expect(newArticles(list(page([])), look([item('n1', '2026-12-27T13:59:55.000Z')]))).toEqual({ count: 1, hasMore: false });
    });

    test('a whole page of new articles with more behind it has more', () => {
        const shown = list(page([item('a', BEFORE)]));

        expect(newArticles(shown, look([item('n2', AFTER), item('n1', AFTER)], 'c1'))).toEqual({ count: 2, hasMore: true });
        expect(newArticles(shown, look([item('n2', AFTER), item('n1', AFTER)]))).toEqual({ count: 2, hasMore: false });
        expect(newArticles(shown, look([item('n1', AFTER), item('a', BEFORE)], 'c1'))).toEqual({ count: 1, hasMore: false });
    });

    test('a look from before the list was read has nothing to add', () => {
        const shown = list(page([item('a', BEFORE)]));

        expect(newArticles(shown, page([item('n1', AFTER), item('a', BEFORE)]))).toBeNull();
        expect(newArticles(shown, look([item('n1', AFTER), item('a', BEFORE)]))).toEqual({ count: 1, hasMore: false });
    });
});

describe('withNewArticles', () => {
    test('keeps a mark made here since the look, either way', () => {
        const shown = list(page([item('a', BEFORE, true), item('b', BEFORE)]));
        const later = look([item('n1', AFTER), item('a', BEFORE), item('b', BEFORE, true)]);

        expect(withNewArticles(shown, later).pages[0]?.items.map(({ id, isRead }) => [id, isRead])).toEqual([['n1', false], ['a', true], ['b', false]]);
    });

    // Newest first, as the server sorts them.
    const at = (id: string, hour: number, isRead = false) => item(id, `2026-12-27T${String(hour).padStart(2, '0')}:00:00.000Z`, isRead);
    const ids = (data: ReturnType<typeof withNewArticles>) => data.pages.map((entry) => entry.items.map(({ id }) => id));

    test('every page loaded stays, with the new ones in their places', () => {
        const shown = list(page([at('d', 12), at('c', 10)], 'c1'), page([at('b', 8), at('a', 6)], 'c2'));
        // One was published before the list's newest, and one between the pages.
        const next = withNewArticles(shown, look([at('n3', 14), at('d', 12), at('n2', 11), at('c', 10), at('n1', 7), at('b', 8)], 'c9'));

        expect(ids(next)).toEqual([['n3', 'd', 'n2', 'c'], ['b', 'n1', 'a']]);
        expect(next.pageParams).toEqual(shown.pageParams);
        expect(next.pages.map((entry) => entry.nextCursor)).toEqual(['c1', 'c2']);
        expect(next.pages[0]?.asOf).toBe('2026-12-27T14:15:00.000Z');
    });

    test('one older than everything loaded waits for Load more, or ends a list with no more to load', () => {
        const old = look([at('b', 12), at('n1', 3)]);

        expect(ids(withNewArticles(list(page([at('b', 12), at('a', 6)], 'c1')), old))).toEqual([['b', 'a']]);
        expect(ids(withNewArticles(list(page([at('b', 12), at('a', 6)])), old))).toEqual([['b', 'a', 'n1']]);
    });

    test('rows that changed nothing keep their objects, so they are not drawn again', () => {
        const shown = list(page([at('b', 12)], 'c1'), page([at('a', 6)]));
        const next = withNewArticles(shown, look([at('n1', 14), at('b', 12)]));

        expect(next.pages[0]?.items[1] === shown.pages[0]?.items[0]).toBe(true);
        expect(next.pages[1] === shown.pages[1]).toBe(true);
    });

    // A whole page of new ones, and more behind it: what lies between them and the list isn't known.
    test('a look that shares no article with the list, and goes on, takes its place', () => {
        const next = withNewArticles(list(page([at('b', 8)], 'c1'), page([at('a', 6)])), look([at('n2', 14), at('n1', 13)], 'c9'));

        expect(ids(next)).toEqual([['n2', 'n1']]);
        expect(next.pageParams).toEqual([null]);
        expect(next.pages[0]).toMatchObject({ nextCursor: 'c9' });
    });
});

test('what a screen reader hears: 1, 5 and 30+', () => {
    const one = { count: 1, hasMore: false };
    const five = { count: 5, hasMore: false };
    const many = { count: 30, hasMore: true };

    expect([one, five, many].map(newArticlesSpoken)).toEqual(['1 new article', '5 new articles', '30+ new articles']);
});
