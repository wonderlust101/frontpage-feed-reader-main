// The sidebar's rows as plain data: the sort, the pins (a pinned feed shows twice), Uncategorized's folder and when it
// stays, the "Saved" flash that redraws only its rows, Move to category ›'s groups, and how a row finds its category or feed.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { feedSearchSources, markSaved, openedCategory, shellRows, sidebarDestinations, sidebarLookups, type ShellRowsSource } from '../../../../src/app/(app)/_lib/sidebar-rows';
import type { ShellCategory } from '../../../../src/components/app-shell/nav-entries';
import { fieldOrNone } from '../../../../src/features/categories/fields';
import type { ReaderCategoriesState, ReaderCategory } from '../../../../src/features/categories/reader-categories';
import { readerCategoryHref, readerFeedHref } from '../../../../src/lib/routes';
import { CATEGORY_LIST, found, subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const STATE: ReaderCategoriesState = { ...CATEGORY_LIST, status: 'ready' };
const FEEDS = SUBSCRIPTION_LIST.subscriptions;
const DESIGN = found(STATE.categories[0]);
const FILM = found(STATE.categories[1]);

function source(changes: Partial<ShellRowsSource> = {}): ShellRowsSource {
    return { state: STATE, feeds: FEEDS, pinEntries: [], sort: 'yours', keepsUncategorized: false, ...changes };
}

function hrefs(rows: readonly { href: string }[] | undefined): string[] {
    return (rows ?? []).map((row) => row.href);
}

function row(href: string): ShellCategory {
    return { href: href as ShellCategory['href'], name: '', color: '' };
}

describe('shellRows', () => {
    test('a feed row carries its iconUrl', () => {
        const withIcon = FEEDS.map((feed) => (feed.feedId === 'f-css' ? { ...feed, iconUrl: 'http://api.test/api/images/icon.webp' } : feed));
        const feeds = shellRows(source({ feeds: withIcon })).categories[1]?.feeds;

        expect(feeds?.find((feed) => feed.href === readerFeedHref('f-css'))?.iconUrl).toBe('http://api.test/api/images/icon.webp');
        expect(feeds?.find((feed) => feed.href === readerFeedHref('f-ux'))?.iconUrl).toBeNull();
    });

    test('Uncategorized, then the categories in the sort, each with its feeds A–Z', () => {
        const rows = shellRows(source());

        expect(hrefs(rows.categories)).toEqual([readerCategoryHref(UNCATEGORIZED), readerCategoryHref('design'), readerCategoryHref('film')]);
        expect(hrefs(rows.categories[1]?.feeds)).toEqual([readerFeedHref('f-css'), readerFeedHref('f-ux')]);
        expect(hrefs(shellRows(source({ sort: 'name-desc' })).categories)).toEqual([readerCategoryHref(UNCATEGORIZED), readerCategoryHref('film'), readerCategoryHref('design')]);
    });

    test('a pinned feed shows among the pins and still under its category', () => {
        const rows = shellRows(source({ pinEntries: [{ type: 'feed', id: 's-css', pinPosition: 0 }] }));

        expect(hrefs(rows.pinned)).toEqual([readerFeedHref('f-css')]);
        expect(hrefs(rows.categories[1]?.feeds)).toContain(readerFeedHref('f-css'));
    });

    test('a pinned category carries its feeds in Pinned', () => {
        const rows = shellRows(source({ pinEntries: [{ type: 'category', id: 'design', pinPosition: 0 }] }));

        expect(hrefs(rows.pinned)).toEqual([readerCategoryHref('design')]);
        expect(hrefs(rows.pinned[0]?.feeds)).toEqual([readerFeedHref('f-css'), readerFeedHref('f-ux')]);
    });

    test('Uncategorized with nothing in it shows, at 0, only while kept (its page is open, or it has shown since the load)', () => {
        const filed: ReaderCategoriesState = { ...STATE, uncategorized: null };
        const feeds = FEEDS.map((feed) => ({ ...feed, categoryId: feed.categoryId ?? 'film' }));
        const [first] = shellRows(source({ state: filed, feeds, keepsUncategorized: true })).categories;

        expect(first).toMatchObject({ href: readerCategoryHref(UNCATEGORIZED), count: 0, feeds: [] });
        expect(hrefs(shellRows(source({ state: filed, feeds })).categories)).not.toContain(readerCategoryHref(UNCATEGORIZED));
    });

    test('Uncategorized is the first folder in every sort, with its inbox icon, its count and its feeds with theirs', () => {
        const unfiled = [subscription('s-a', 'f-a', 'Alpha', null), subscription('s-b', 'f-b', 'Bravo', null), subscription('s-c', 'f-c', 'Charlie', null)];
        const counts = [{ feedId: 'f-a', unread: 1 }, { feedId: 'f-b', unread: 2 }, { feedId: 'f-c', unread: 3 }];
        const state: ReaderCategoriesState = { ...STATE, uncategorized: { unread: 6 }, feeds: [...STATE.feeds, ...counts] };
        const feeds = [...FEEDS.filter((feed) => feed.categoryId !== null), ...unfiled];

        for (const sort of ['yours', 'unread', 'fewest', 'name', 'name-desc'] as const)
            expect(shellRows(source({ state, feeds, sort })).categories[0]).toMatchObject({ href: readerCategoryHref(UNCATEGORIZED), icon: 'empty-inbox', count: 6 });

        expect(shellRows(source({ state, feeds })).categories[0]?.feeds?.map((feed) => [feed.name, feed.count])).toEqual([['Alpha', 1], ['Bravo', 2], ['Charlie', 3]]);
    });
});

describe('shellRows: feed health', () => {
    function withHealth(changes: Record<string, Subscription['health']>): Subscription[] {
        return FEEDS.map((feed) => {
            const health = changes[feed.id];

            return health ? { ...feed, health } : feed;
        });
    }

    test("a dead feed's row and its category's row carry the mark", () => {
        const rows = shellRows(source({ feeds: withHealth({ 's-css': 'dead' }) }));

        expect(rows.categories[1]?.feeds?.[0]?.health).toEqual({ state: 'dead', label: 'Stopped working' });
        expect(rows.categories[1]?.feeds?.[1]?.health).toBeUndefined();
        expect(rows.categories[1]?.health).toEqual({ state: 'dead', label: '1 feed needs attention' });
        expect(rows.categories[2]?.health).toBeUndefined();
    });

    test('a category wears the mark of its worst feed and counts them all: one that needs the reader outweighs one that may pass', () => {
        const rows = shellRows(source({ feeds: withHealth({ 's-css': 'error', 's-ux': 'dead' }) }));

        expect(rows.categories[1]?.feeds?.[0]?.health).toEqual({ state: 'unreachable', label: 'Can’t reach' });
        expect(rows.categories[1]?.health).toEqual({ state: 'dead', label: '2 feeds need attention' });
    });

    test('a category whose broken feeds may all come back by themselves wears an amber mark, one that needs a new address a red one', () => {
        const problem = (id: string, code: 'http_5xx' | 'not_a_feed') => ({ [id]: { code, message: '', upstreamStatus: null, retryable: code === 'http_5xx' } });
        const rows = (errors: Record<string, Subscription['lastError']>) =>
            shellRows(source({ feeds: withHealth(Object.fromEntries(Object.keys(errors).map((id) => [id, 'error' as const]))).map((feed) => ({ ...feed, lastError: errors[feed.id] ?? null })) }));

        expect(rows(problem('s-css', 'http_5xx')).categories[1]?.health).toEqual({ state: 'passing', label: '1 feed isn’t updating' });
        expect(rows({ ...problem('s-css', 'http_5xx'), ...problem('s-ux', 'not_a_feed') }).categories[1]?.health).toEqual({ state: 'failing', label: '2 feeds need attention' });
    });

    test('a quiet feed is not broken: no mark on it or its category', () => {
        const rows = shellRows(source({ feeds: withHealth({ 's-css': 'stale' }) }));

        expect(rows.categories[1]?.feeds?.[0]?.health).toBeUndefined();
        expect(rows.categories[1]?.health).toBeUndefined();
    });

    test('Uncategorized, a pinned category and a pinned feed carry the mark too', () => {
        const pinEntries = [{ type: 'category' as const, id: 'design', pinPosition: 0 }, { type: 'feed' as const, id: 's-misc', pinPosition: 1 }];
        const rows = shellRows(source({ feeds: withHealth({ 's-ux': 'error', 's-misc': 'error' }), pinEntries }));

        expect(rows.categories[0]).toMatchObject({ href: readerCategoryHref(UNCATEGORIZED), health: { state: 'unreachable', label: '1 feed isn’t updating' } });
        expect(rows.pinned[0]?.health).toEqual({ state: 'unreachable', label: '1 feed isn’t updating' });
        expect(rows.pinned[1]?.health).toEqual({ state: 'unreachable', label: 'Can’t reach' });
    });

    test("a saved flash keeps a row's mark", () => {
        const rows = shellRows(source({ feeds: withHealth({ 's-css': 'dead' }) })).categories;
        const marked = markSaved(rows, { id: 'f-css', word: 'Saved', since: 0 }, () => {});

        expect(marked[1]?.health).toEqual({ state: 'dead', label: '1 feed needs attention' });
        expect(marked[1]?.feeds?.[0]?.health).toEqual({ state: 'dead', label: 'Stopped working' });
    });
});

describe('openedCategory', () => {
    test("a feed's page opens its category, Uncategorized too, unless the feed is pinned", () => {
        const pinned = FEEDS.map((feed) => (feed.id === 's-css' ? { ...feed, pinPosition: 0 } : feed));

        expect(openedCategory(readerFeedHref('f-css'), FEEDS)).toBe('design');
        expect(openedCategory(readerFeedHref('f-css'), pinned)).toBeNull();
        expect(openedCategory(readerFeedHref('f-misc'), FEEDS)).toBe(UNCATEGORIZED);
        expect(openedCategory('/all', FEEDS)).toBeNull();
    });
});

describe('markSaved', () => {
    test('only the saved row and the category holding it are new objects', () => {
        const rows = shellRows(source()).categories;
        const marked = markSaved(rows, { id: 'f-css', word: 'Saved', since: 0 }, () => {});

        expect(marked[1]).not.toBe(rows[1]);
        expect(marked[1]?.feeds?.[0]).toMatchObject({ href: readerFeedHref('f-css'), saved: 'Saved' });
        expect(marked[1]?.feeds?.[1]).toBe(found(rows[1]?.feeds?.[1]));
        expect(marked[0]).toBe(found(rows[0]));
        expect(marked[2]).toBe(found(rows[2]));
    });

    test('feeds added together are all marked, with the same word', () => {
        const rows = shellRows(source()).categories;
        const marked = markSaved(rows, { id: 'f-css', word: 'Added', others: ['f-ux'], since: 0 }, () => {});

        expect(marked[1]?.feeds?.map((feed) => feed.saved)).toEqual(['Added', 'Added']);
    });

    test('a renamed row keeps its flash: rows go by id, and its address follows the new slug', () => {
        const renamed = { ...STATE, categories: STATE.categories.map((entry) => (entry.id === 'design' ? { ...entry, name: 'Craft', slug: 'craft' } : entry)) };
        const marked = markSaved(shellRows(source({ state: renamed })).categories, { id: 'design', word: 'Saved', since: 0 }, () => {});

        expect(marked[1]).toMatchObject({ id: 'design', href: '/category/craft', name: 'Craft', saved: 'Saved' });
    });

    test('a feed row is named by its feed id and links by its slug', () => {
        const feeds = FEEDS.map((feed) => (feed.feedId === 'f-css' ? { ...feed, slug: 'css-tricks' } : feed));

        expect(shellRows(source({ feeds })).categories[1]?.feeds?.[0]).toMatchObject({ id: 'f-css', href: '/feed/css-tricks' });
    });

    test('with nothing saved, every row is the same object', () => {
        const rows = shellRows(source()).categories;

        markSaved(rows, null, () => {}).forEach((entry, index) => expect(entry).toBe(found(rows[index])));
    });

    test("a drop's Undo rides on its row: pressing it undoes and ends the flash, as the window's end does", () => {
        const rows = shellRows(source()).categories;
        const undone: string[] = [];
        const ended: string[] = [];
        const design = found(rows.find((row) => row.name === 'Design'));
        const marked = markSaved(rows, { id: 'design', word: 'Filed', undo: () => void undone.push('undo'), since: 5 }, (id) => void ended.push(id));
        const row = found(marked.find((entry) => entry.href === design.href));

        row.undo?.onUndo();
        row.undo?.onEnd();

        expect(undone).toEqual(['undo']);
        expect(row.undo?.since).toBe(5);
        expect(ended).toEqual(['design', 'design']);
        expect(marked.filter((entry) => entry.undo)).toHaveLength(1);
    });
});

describe('sidebarDestinations', () => {
    const NEWS: ReaderCategory = { ...DESIGN, id: 'news', name: 'News' };
    const destinations = [null, 'design', 'film', 'news'].map((id) => ({ id, name: id ?? 'Uncategorized', color: '' }));

    test('the pinned categories in pin order, then Uncategorized and the rest in the sort, a rule between, as the sidebar groups them', () => {
        const shown = [DESIGN, { ...FILM, pinPosition: 0 }, NEWS];
        const pins = [{ type: 'category' as const, id: 'film', pinPosition: 0 }, { type: 'feed' as const, id: 's-css', pinPosition: 1 }];
        const result = sidebarDestinations(destinations, pins, shown);

        expect(result.map((entry) => entry.id)).toEqual(['film', null, 'design', 'news']);
        expect(result.map((entry) => entry.startsGroup)).toEqual([false, true, false, false]);
    });

    test('a pin with no destination is skipped', () => {
        const result = sidebarDestinations(destinations, [{ type: 'category', id: 'gone', pinPosition: 0 }], [DESIGN]);

        expect(result.map((entry) => entry.id)).toEqual([null, 'design']);
        expect(result.map((entry) => entry.startsGroup)).toEqual([false, false]);
    });
});

describe('sidebarLookups', () => {
    test('a row finds its category or feed by href, and what pinning it would pin', () => {
        const lookups = sidebarLookups(STATE.categories, FEEDS);

        expect(lookups.category(row(readerCategoryHref('design')))).toBe(DESIGN);
        expect(lookups.feed(row(readerFeedHref('f-css')))?.id).toBe('s-css');
        expect(lookups.pinTarget(row(readerCategoryHref('design')))).toEqual({ type: 'category', id: 'design' });
        expect(lookups.pinTarget(row(readerFeedHref('f-css')))).toEqual({ type: 'feed', id: 's-css' });
        expect(lookups.pinTarget(row(readerCategoryHref(UNCATEGORIZED)))).toBeNull();
    });
});

describe('feedSearchSources', () => {
    test('one source per feed, with its category name or Uncategorized, and the tile its sidebar row has', () => {
        const sources = feedSearchSources(FEEDS, STATE.categories);
        const css = sources.find((entry) => entry.href === readerFeedHref('f-css'));
        const cssFeed = found(FEEDS.find((feed) => feed.feedId === 'f-css'));

        expect(sources).toHaveLength(FEEDS.length);
        expect(css).toEqual({
            href: readerFeedHref('f-css'),
            name: cssFeed.title,
            detail: 'Design',
            categoryHref: readerCategoryHref('design'),
            color: fieldOrNone(DESIGN.color).color,
            iconUrl: cssFeed.iconUrl,
        });
        expect(sources.filter((entry) => entry.detail === 'Uncategorized').every((entry) => entry.categoryHref === readerCategoryHref(UNCATEGORIZED))).toBe(true);
    });

    test('a categorised feed whose category is not loaded yet is not called Uncategorized', () => {
        const [source] = feedSearchSources([found(FEEDS.find((feed) => feed.feedId === 'f-css'))], []);

        expect(source?.detail).toBe('');
    });
});
