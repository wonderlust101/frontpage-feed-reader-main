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
        const look = page([item('n1', AFTER), item('a', BEFORE), item('b', BEFORE, true)]);

        expect(withNewArticles(shown, look).pages[0]?.items.map(({ id, isRead }) => [id, isRead])).toEqual([['n1', false], ['a', true], ['b', false]]);
    });

    test('is one page, with the look\'s cursor and asOf', () => {
        const shown = list(page([item('a', BEFORE)], 'c1'), page([item('b', BEFORE)]));
        const next = withNewArticles(shown, page([item('n1', AFTER)], 'c9', AFTER));

        expect(next.pageParams).toEqual([null]);
        expect(next.pages).toHaveLength(1);
        expect(next.pages[0]).toMatchObject({ nextCursor: 'c9', asOf: AFTER });
    });
});

test('what a screen reader hears: 1, 5 and 30+', () => {
    const one = { count: 1, hasMore: false };
    const five = { count: 5, hasMore: false };
    const many = { count: 30, hasMore: true };

    expect([one, five, many].map(newArticlesSpoken)).toEqual(['1 new article', '5 new articles', '30+ new articles']);
});
