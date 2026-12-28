// scopeFromPath: the list a reader path names, by slug, a list page's own or an open article's, and none off the lists;
// articleFromPath: the open article's short id; resolvePathScope: the slug turned into an id through the reader's lists.

import { describe, expect, test } from 'bun:test';
import { articleFromPath, resolvePathScope, scopeFromPath } from '../../../../src/app/(app)/_lib/page-scope';

const LOOKUPS = {
    categories: [{ id: 'c-uuid', slug: 'tech-news' }],
    feeds: [{ feedId: 'f-uuid', slug: 'the-verge' }],
};

describe('scopeFromPath', () => {
    test('All Items, and an article read in it', () => {
        expect(scopeFromPath('/all')).toEqual({ kind: 'all' });
        expect(scopeFromPath('/all/x7Kp2mQa')).toEqual({ kind: 'all' });
    });

    test('a category page, Uncategorized among them, and an article read in one', () => {
        expect(scopeFromPath('/category/tech-news')).toEqual({ kind: 'category', slug: 'tech-news' });
        expect(scopeFromPath('/category/uncategorized')).toEqual({ kind: 'category', slug: 'uncategorized' });
        expect(scopeFromPath('/category/tech-news/x7Kp2mQa')).toEqual({ kind: 'category', slug: 'tech-news' });
    });

    test('a feed page, and an article read in it', () => {
        expect(scopeFromPath('/feed/the-verge')).toEqual({ kind: 'feed', slug: 'the-verge' });
        expect(scopeFromPath('/feed/the-verge/x7Kp2mQa')).toEqual({ kind: 'feed', slug: 'the-verge' });
    });

    test('Settings, the old one-letter addresses and paths outside the reader have no list', () => {
        expect(scopeFromPath('/settings')).toBeNull();
        expect(scopeFromPath('/settings/subscriptions')).toBeNull();
        expect(scopeFromPath('/c/design')).toBeNull();
        expect(scopeFromPath('/feed')).toBeNull();
        expect(scopeFromPath('/category/tech-news/x7Kp2mQa/more')).toBeNull();
    });

    test('Discover, and an article read there, are in none of the reader\'s lists', () => {
        expect(scopeFromPath('/discover')).toBeNull();
        expect(scopeFromPath('/discover/nasa/x7Kp2mQa')).toBeNull();
    });
});

describe('articleFromPath', () => {
    test("an article's short id, one part after its list; none on a list page", () => {
        expect(articleFromPath('/all/x7Kp2mQa')).toBe('x7Kp2mQa');
        expect(articleFromPath('/category/tech-news/x7Kp2mQa')).toBe('x7Kp2mQa');
        expect(articleFromPath('/feed/the-verge/x7Kp2mQa')).toBe('x7Kp2mQa');
        expect(articleFromPath('/feed/the-verge')).toBeNull();
        expect(articleFromPath('/all')).toBeNull();
        expect(articleFromPath('/settings/reading')).toBeNull();
    });

    test('an article read on Discover, after its feed', () => {
        expect(articleFromPath('/discover/nasa/x7Kp2mQa')).toBe('x7Kp2mQa');
        expect(articleFromPath('/discover/nasa')).toBeNull();
        expect(articleFromPath('/discover')).toBeNull();
    });
});

describe('resolvePathScope', () => {
    test('finds a category or feed by its slug, and names it by id', () => {
        expect(resolvePathScope({ kind: 'category', slug: 'tech-news' }, LOOKUPS)).toEqual({ kind: 'category', id: 'c-uuid', slug: 'tech-news' });
        expect(resolvePathScope({ kind: 'feed', slug: 'the-verge' }, LOOKUPS)).toEqual({ kind: 'feed', id: 'f-uuid', slug: 'the-verge' });
    });

    test('All Items and Uncategorized need no lookup', () => {
        expect(resolvePathScope({ kind: 'all' }, LOOKUPS)).toEqual({ kind: 'all' });
        expect(resolvePathScope({ kind: 'category', slug: 'uncategorized' }, LOOKUPS)).toEqual({ kind: 'category', id: 'uncategorized', slug: 'uncategorized' });
    });

    test('an unknown slug, or an id where the slug goes, is no list', () => {
        expect(resolvePathScope({ kind: 'category', slug: 'design' }, LOOKUPS)).toBeNull();
        expect(resolvePathScope({ kind: 'category', slug: 'c-uuid' }, LOOKUPS)).toBeNull();
        expect(resolvePathScope({ kind: 'feed', slug: 'f-uuid' }, LOOKUPS)).toBeNull();
    });
});
