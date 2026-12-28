// Settings › Subscriptions as plain data: what the URL means, which rows each view shows in which order, and what a
// selection is.

import { MAX_SUBSCRIPTION_BATCH, type Subscription } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import {
    batchLimitHint,
    categoryRows,
    categorySearchNote,
    feedRows,
    feedSearchNote,
    libraryGroups,
    managerSearch,
    parseManagerQuery,
    selectionLabel,
    shownRowKeys,
    sortBy,
    summarizeSelection,
    type ManagerQuery,
} from '../../../../../../src/app/(app)/settings/subscriptions/_lib/manager-view';
import type { ReaderCategory } from '../../../../../../src/features/categories/reader-categories';
import { categoryKey, feedKey } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/focus-library-row';

function category(id: string, name: string, position: number, unread = 0): ReaderCategory {
    return { id, slug: id, name, color: null, position, pinPosition: null, layout: null, unread };
}

function feed(id: string, title: string, categoryId: string | null, overrides: Partial<Subscription> = {}): Subscription {
    return {
        id,
        feedId: `feed-${id}`,
        slug: `feed-${id}`,
        url: `https://${id}.example/feed.xml`,
        title,
        customTitle: null,
        feedTitle: title,
        siteUrl: null,
        iconUrl: null,
        categoryId,
        health: 'active',
        lastSuccessAt: null,
        lastFetchedAt: null,
        lastError: null,
        createdAt: '2026-11-01T10:00:00.000Z',
        pinPosition: null,
        layout: null,
        ...overrides,
    };
}

function query(params: Record<string, string> = {}): ManagerQuery {
    return parseManagerQuery(new URLSearchParams(params));
}

const DESIGN = category('design', 'Design', 1, 4);
const NEWS = category('news', 'World news', 0, 23);
const FILM = category('film', 'Film', 2);
const CATEGORIES = [DESIGN, NEWS, FILM];

const FEEDS = [
    feed('nng', 'Nielsen Norman Group', 'design', { createdAt: '2026-10-21T10:00:00.000Z', pinPosition: 0 }),
    feed('alist', 'A List Apart', 'design', { createdAt: '2026-10-03T10:00:00.000Z' }),
    feed('defunct', 'Defunct Tech Blog', null, { health: 'error', createdAt: '2026-09-02T10:00:00.000Z' }),
    feed('bbc', 'BBC News', 'news', { health: 'dead', customTitle: 'BBC', title: 'BBC', createdAt: '2026-11-12T10:00:00.000Z' }),
];

function titles(feeds: Subscription[]) {
    return feeds.map((entry) => entry.title);
}

describe('parseManagerQuery and managerSearch', () => {
    test('into is read with the Feeds view only, and never written back', () => {
        expect(query({ view: 'feeds', into: 'design' }).into).toBe('design');
        expect(query({ view: 'categories', into: 'design' }).into).toBeNull();
        expect(managerSearch(query({ view: 'feeds', into: 'design' }))).toBe('?view=feeds');
    });

    test('the plain page is All Items in your order, and writes back as no search at all', () => {
        expect(query()).toEqual({ view: 'all', feed: null, into: null, category: null, status: 'all', sort: 'order', direction: 'asc' });
        expect(managerSearch(query())).toBe('');
    });

    test('the Feeds view keeps its filters, defaults to A–Z and round-trips', () => {
        const feeds = query({ view: 'feeds', category: 'design', status: 'attention', sort: 'subscribed', dir: 'asc' });

        expect(feeds).toEqual({ view: 'feeds', feed: null, into: null, category: 'design', status: 'attention', sort: 'subscribed', direction: 'asc' });
        expect(managerSearch(feeds)).toBe('?view=feeds&category=design&status=attention&sort=subscribed&dir=asc');
        expect(query({ view: 'feeds' }).sort).toBe('name');
    });

    test('unknown or out-of-place values fall back: a feeds-only filter is dropped on another view', () => {
        expect(query({ view: 'tiles', sort: 'unread' })).toEqual(query());
        expect(query({ view: 'categories', status: 'pinned', category: 'design', sort: 'subscribed' })).toEqual({
            view: 'categories',
            feed: null,
            into: null,
            category: null,
            status: 'all',
            sort: 'order',
            direction: 'asc',
        });
    });

    test('feed is read only on the Feeds view, and never written back', () => {
        expect(query({ view: 'feeds', feed: 'abc' }).feed).toBe('abc');
        expect(query({ view: 'all', feed: 'abc' }).feed).toBeNull();
        expect(managerSearch(query({ view: 'feeds', feed: 'abc' }))).toBe('?view=feeds');
    });

    test('picking a column sorts it the natural way, and again turns it around', () => {
        const byUnread = sortBy(query({ view: 'categories' }), 'unread');

        expect(byUnread.direction).toBe('desc');
        expect(sortBy(byUnread, 'unread').direction).toBe('asc');
        expect(sortBy(sortBy(byUnread, 'unread'), 'unread').direction).toBe('desc');
    });
});

describe('feedRows', () => {
    test('A–Z by default, each feed once', () => {
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds' }), ''))).toEqual(['A List Apart', 'BBC', 'Defunct Tech Blog', 'Nielsen Norman Group']);
    });

    test('searches the title, the feed’s own title and the address', () => {
        const feeds = query({ view: 'feeds' });

        expect(titles(feedRows(FEEDS, CATEGORIES, feeds, 'bbc news'))).toEqual(['BBC']);
        expect(titles(feedRows(FEEDS, CATEGORIES, feeds, 'alist.example'))).toEqual(['A List Apart']);
    });

    // The placeholder says "Search feeds and categories": a feed's category is searched too.
    test("searches each feed's category name, Uncategorized included", () => {
        const feeds = query({ view: 'feeds' });

        expect(titles(feedRows(FEEDS, CATEGORIES, feeds, 'design'))).toEqual(['A List Apart', 'Nielsen Norman Group']);
        expect(titles(feedRows(FEEDS, CATEGORIES, feeds, 'uncateg'))).toEqual(['Defunct Tech Blog']);
    });

    test('filters by category (Uncategorized too), pinned and needs attention', () => {
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', category: 'design' }), ''))).toEqual(['A List Apart', 'Nielsen Norman Group']);
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', category: 'uncategorized' }), ''))).toEqual(['Defunct Tech Blog']);
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', status: 'pinned' }), ''))).toEqual(['Nielsen Norman Group']);
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', status: 'attention' }), ''))).toEqual(['BBC', 'Defunct Tech Blog']);
    });

    // A quiet feed works: Settings shows it as Quiet lately, but it needs nothing.
    test('needs attention leaves out a quiet feed', () => {
        const quiet = [...FEEDS, feed('quiet', 'Quiet Blog', 'news', { health: 'stale' })];

        expect(titles(feedRows(quiet, CATEGORIES, query({ view: 'feeds', status: 'attention' }), ''))).toEqual(['BBC', 'Defunct Tech Blog']);
    });

    test('sorts by category name (Uncategorized last), newest subscribed first, and the worst status first', () => {
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', sort: 'category' }), ''))).toEqual(['A List Apart', 'Nielsen Norman Group', 'BBC', 'Defunct Tech Blog']);
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', sort: 'subscribed' }), ''))).toEqual(['BBC', 'Nielsen Norman Group', 'A List Apart', 'Defunct Tech Blog']);
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', sort: 'status' }), ''))).toEqual(['BBC', 'Defunct Tech Blog', 'A List Apart', 'Nielsen Norman Group']);
    });

    test('turned around, the main order reverses and ties stay A–Z', () => {
        expect(titles(feedRows(FEEDS, CATEGORIES, query({ view: 'feeds', sort: 'category', dir: 'desc' }), ''))).toEqual(['Defunct Tech Blog', 'BBC', 'A List Apart', 'Nielsen Norman Group']);
    });
});

describe('categoryRows', () => {
    test('your order by default, with how many feeds each holds', () => {
        expect(categoryRows(CATEGORIES, FEEDS, query({ view: 'categories' }), '').map(({ category: entry, feedCount }) => [entry.name, feedCount])).toEqual([
            ['World news', 1],
            ['Design', 2],
            ['Film', 0],
        ]);
    });

    test('the fullest and the unreadest first, A–Z, and a search by name', () => {
        const names = (sort: string, search = '') => categoryRows(CATEGORIES, FEEDS, query({ view: 'categories', sort }), search).map((row) => row.category.name);

        expect(names('feeds')).toEqual(['Design', 'World news', 'Film']);
        expect(names('unread')).toEqual(['World news', 'Design', 'Film']);
        expect(names('name')).toEqual(['Design', 'Film', 'World news']);
        expect(names('order', 'des')).toEqual(['Design']);
    });

    test('a search finds a category by the feeds it holds', () => {
        expect(categoryRows(CATEGORIES, FEEDS, query({ view: 'categories' }), 'nielsen').map((row) => row.category.name)).toEqual(['Design']);
    });
});

describe('libraryGroups', () => {
    test('categories in your order with their feeds A–Z, Uncategorized last, an empty category kept', () => {
        const groups = libraryGroups(CATEGORIES, FEEDS, query(), '');

        expect(groups.map((group) => [group.category?.name ?? 'Uncategorized', titles(group.feeds), group.feedCount])).toEqual([
            ['World news', ['BBC'], 1],
            ['Design', ['A List Apart', 'Nielsen Norman Group'], 2],
            ['Film', [], 0],
            ['Uncategorized', ['Defunct Tech Blog'], 1],
        ]);
    });

    test('a search shows a matching category with all its feeds, others with just their matching feeds, and hides the rest', () => {
        const groups = libraryGroups(CATEGORIES, FEEDS, query(), 'design');

        expect(groups.map((group) => [group.category?.name ?? 'Uncategorized', titles(group.feeds)])).toEqual([['Design', ['A List Apart', 'Nielsen Norman Group']]]);
        expect(libraryGroups(CATEGORIES, FEEDS, query(), 'nielsen').map((group) => titles(group.feeds))).toEqual([['Nielsen Norman Group']]);
    });

    test('Uncategorized is left out while it holds no feeds', () => {
        expect(libraryGroups([DESIGN], FEEDS.slice(0, 2), query(), '').map((group) => group.category?.name)).toEqual(['Design']);
    });
});

describe('selection', () => {
    test('says what kind it is, from rows that still exist', () => {
        const summary = summarizeSelection(new Set([categoryKey('design'), categoryKey('gone')]), CATEGORIES, FEEDS, 'categories');

        expect(summary.kind).toBe('categories');
        expect(selectionLabel(summary)).toBe('1 category selected');
        expect(summarizeSelection(new Set([feedKey('nng')]), CATEGORIES, FEEDS, 'feeds').kind).toBe('feeds');
        expect(summarizeSelection(new Set([feedKey('gone')]), CATEGORIES, FEEDS, 'feeds').kind).toBe('none');
    });

    test('in All, feeds all from one category say which (a heading picks its own), and feeds from several only count', () => {
        const label = (...ids: string[]) => selectionLabel(summarizeSelection(new Set(ids.map(feedKey)), CATEGORIES, FEEDS, 'all'));

        expect(label('nng', 'alist')).toBe('2 feeds in Design selected');
        expect(label('defunct')).toBe('1 feed in Uncategorized selected');
        expect(label('nng', 'bbc')).toBe('2 feeds selected');
    });

    test('in Feeds, where no heading picks them, feeds from one category only count', () => {
        const summary = summarizeSelection(new Set([feedKey('nng'), feedKey('alist')]), CATEGORIES, FEEDS, 'feeds');

        expect(summary.group).toBeUndefined();
        expect(selectionLabel(summary)).toBe('2 feeds selected');
    });

    test('explains the batch limit only past it', () => {
        const many = Array.from({ length: MAX_SUBSCRIPTION_BATCH + 1 }, (_, index) => feed(String(index), `Feed ${index}`, null));

        expect(batchLimitHint({ kind: 'feeds', categories: [], feeds: many.slice(1) })).toBeNull();
        expect(batchLimitHint({ kind: 'feeds', categories: [], feeds: many })).toContain('up to 1,000 feeds');
    });
});

describe('shown rows and Select all', () => {
    test("All's rows to pick are its feeds: a heading's box picks its group, so categories aren't among them", () => {
        const groups = libraryGroups(CATEGORIES, FEEDS, query(), '');
        const shown = shownRowKeys('all', { groups, categoryList: [], feedList: [] });

        expect(shown).not.toContain(categoryKey('design'));
        expect(shown).toContain(feedKey('nng'));
        expect(shown).toContain(feedKey('bbc'));
        expect(shown).toContain(feedKey('defunct'));
        expect(shown).not.toContain('uncategorized');
    });

    test('the Categories and Feeds views show every row they list', () => {
        const categoryList = categoryRows(CATEGORIES, FEEDS, query({ view: 'categories' }), '');

        expect(shownRowKeys('categories', { groups: [], categoryList, feedList: [] })).toEqual(categoryList.map((row) => categoryKey(row.category.id)));
        expect(shownRowKeys('feeds', { groups: [], categoryList: [], feedList: FEEDS })).toEqual(FEEDS.map((entry) => feedKey(entry.id)));
    });
});

// A row a search found says why when nothing it shows matches, so a bulk action never catches a row by surprise.
describe('why a search found a row', () => {
    const renamed = feed('css', 'My CSS feed', 'design', { feedTitle: 'CSS-Tricks', url: 'https://css-tricks.example/rss' });

    test('nothing to say when what the row shows matches, or with no search', () => {
        expect(feedSearchNote(renamed, 'my css', ['My CSS feed', 'css-tricks.example'])).toBeNull();
        expect(feedSearchNote(renamed, 'tricks.example', ['My CSS feed', 'css-tricks.example'])).toBeNull();
        expect(feedSearchNote(renamed, ' ', ['My CSS feed'])).toBeNull();
    });

    test('a renamed feed found by its own title says so, and one found by its address says that', () => {
        expect(feedSearchNote(renamed, 'tricks', ['My CSS feed', 'example.org'])).toBe('Matches the feed’s own title, “CSS-Tricks”');
        expect(feedSearchNote(renamed, '/rss', ['My CSS feed', 'example.org'])).toBe('Matches its address');
    });

    test('a category found by a feed it holds names it, and how many more', () => {
        expect(categorySearchNote(DESIGN, FEEDS, 'design')).toBeNull();
        expect(categorySearchNote(DESIGN, FEEDS, 'nielsen')).toBe('Holds “Nielsen Norman Group”');
        expect(categorySearchNote(DESIGN, FEEDS, 'a')).toBe('Holds “Nielsen Norman Group” and 1 more');
    });
});
