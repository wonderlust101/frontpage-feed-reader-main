// The sidebar's rows as plain data: the sort, the pins (a pinned feed shows twice), Uncategorized on its own page, the
// "Saved" flash that redraws only its rows, Move to category ›'s groups, and how a row finds its category or feed.

import { UNCATEGORIZED } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { markSaved, openedCategory, shellRows, sidebarDestinations, sidebarLookups, type ShellRowsSource } from '../../../../src/app/user/_lib/sidebar-rows';
import type { ShellCategory } from '../../../../src/components/app-shell/nav-entries';
import type { ReaderCategoriesState, ReaderCategory } from '../../../../src/features/categories/reader-categories';
import { readerCategoryHref, readerFeedHref } from '../../../../src/lib/routes';
import { CATEGORY_LIST, found, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const STATE: ReaderCategoriesState = { ...CATEGORY_LIST, status: 'ready' };
const FEEDS = SUBSCRIPTION_LIST.subscriptions;
const DESIGN = found(STATE.categories[0]);
const FILM = found(STATE.categories[1]);

function source(changes: Partial<ShellRowsSource> = {}): ShellRowsSource {
    return { state: STATE, feeds: FEEDS, pinEntries: [], sort: 'yours', isOnUncategorized: false, ...changes };
}

function hrefs(rows: readonly { href: string }[] | undefined): string[] {
    return (rows ?? []).map((row) => row.href);
}

function row(href: string): ShellCategory {
    return { href: href as ShellCategory['href'], name: '', color: '' };
}

describe('shellRows', () => {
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

    test('Uncategorized with nothing in it stays only on its own page', () => {
        const empty: ReaderCategoriesState = { ...STATE, uncategorized: null };

        expect(hrefs(shellRows(source({ state: empty })).categories)).not.toContain(readerCategoryHref(UNCATEGORIZED));
        expect(shellRows(source({ state: empty, isOnUncategorized: true })).categories[0]).toMatchObject({ href: readerCategoryHref(UNCATEGORIZED), count: 0 });
    });
});

describe('openedCategory', () => {
    test("a feed's page opens its category, unless the feed is pinned or has none", () => {
        const pinned = FEEDS.map((feed) => (feed.id === 's-css' ? { ...feed, pinPosition: 0 } : feed));

        expect(openedCategory(readerFeedHref('f-css'), FEEDS)).toBe(readerCategoryHref('design'));
        expect(openedCategory(readerFeedHref('f-css'), pinned)).toBeNull();
        expect(openedCategory(readerFeedHref('f-misc'), FEEDS)).toBeNull();
        expect(openedCategory('/user', FEEDS)).toBeNull();
    });
});

describe('markSaved', () => {
    test('only the saved row and the category holding it are new objects', () => {
        const rows = shellRows(source()).categories;
        const marked = markSaved(rows, { href: readerFeedHref('f-css'), word: 'Saved' });

        expect(marked[1]).not.toBe(rows[1]);
        expect(marked[1]?.feeds?.[0]).toMatchObject({ href: readerFeedHref('f-css'), saved: 'Saved' });
        expect(marked[1]?.feeds?.[1]).toBe(found(rows[1]?.feeds?.[1]));
        expect(marked[0]).toBe(found(rows[0]));
        expect(marked[2]).toBe(found(rows[2]));
    });

    test('with nothing saved, every row is the same object', () => {
        const rows = shellRows(source()).categories;

        markSaved(rows, null).forEach((entry, index) => expect(entry).toBe(found(rows[index])));
    });
});

describe('sidebarDestinations', () => {
    const NEWS: ReaderCategory = { ...DESIGN, id: 'news', name: 'News' };
    const destinations = [null, 'design', 'film', 'news'].map((id) => ({ id, name: id ?? 'Uncategorized', color: '' }));

    test('Uncategorized, then the pinned categories in pin order, then the rest in the sort, a rule before each group', () => {
        const shown = [DESIGN, { ...FILM, pinPosition: 0 }, NEWS];
        const pins = [{ type: 'category' as const, id: 'film', pinPosition: 0 }, { type: 'feed' as const, id: 's-css', pinPosition: 1 }];
        const result = sidebarDestinations(destinations, pins, shown);

        expect(result.map((entry) => entry.id)).toEqual([null, 'film', 'design', 'news']);
        expect(result.map((entry) => entry.startsGroup)).toEqual([false, true, true, false]);
    });

    test('a pin with no destination is skipped', () => {
        const result = sidebarDestinations(destinations, [{ type: 'category', id: 'gone', pinPosition: 0 }], [DESIGN]);

        expect(result.map((entry) => entry.id)).toEqual([null, 'design']);
        expect(result[1]?.startsGroup).toBe(true);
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
