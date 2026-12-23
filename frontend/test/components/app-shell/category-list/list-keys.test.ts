// The category list's keys as plain decisions: ↑/↓/Home/End between rows, type-ahead on names, and → / ← in the tree of
// categories and their feeds.

import { describe, expect, test } from 'bun:test';
import { rowKey } from '../../../../src/components/app-shell/arrange/arrange-kit';
import { isTypeAhead, nextIndex, treeStep, typeAhead, type Entry } from '../../../../src/components/app-shell/category-list/list-keys';
import type { ShellCategory } from '../../../../src/components/app-shell/nav-entries';

const NONE = { altKey: false, ctrlKey: false, metaKey: false };
const FRESH = { text: '', at: 0 };
const TITLES = ['All items', 'Design', 'Film', 'Design news', 'World news'];

function category(href: string, feeds: string[] = []): ShellCategory {
    return { href: href as ShellCategory['href'], name: href, color: '', feeds: feeds.map((feed) => ({ href: feed as ShellCategory['href'], name: feed, color: '' })) };
}

describe('nextIndex', () => {
    test('↑ and ↓ step one row, Home and End go to the ends, and the ends stop there', () => {
        expect(nextIndex('ArrowDown', 1, 5)).toBe(2);
        expect(nextIndex('ArrowUp', 1, 5)).toBe(0);
        expect(nextIndex('Home', 3, 5)).toBe(0);
        expect(nextIndex('End', 0, 5)).toBe(4);
        expect(nextIndex('ArrowDown', 4, 5)).toBeUndefined();
        expect(nextIndex('ArrowUp', 0, 5)).toBeUndefined();
        expect(nextIndex('Enter', 2, 5)).toBeUndefined();
    });
});

describe('type-ahead', () => {
    test('a printable key with no modifier; a space only inside a run', () => {
        expect(isTypeAhead('d', NONE, 1000, FRESH)).toBe(true);
        expect(isTypeAhead('d', { ...NONE, ctrlKey: true }, 1000, FRESH)).toBe(false);
        expect(isTypeAhead('ArrowDown', NONE, 1000, FRESH)).toBe(false);
        expect(isTypeAhead(' ', NONE, 1000, FRESH)).toBe(false);
        expect(isTypeAhead(' ', NONE, 1000, { text: 'world', at: 800 })).toBe(true);
    });

    test('one letter goes to the next row starting with it, and on round', () => {
        expect(typeAhead(FRESH, 'd', 1000, TITLES, 0).match).toBe(1);
        expect(typeAhead(FRESH, 'd', 1000, TITLES, 1).match).toBe(3);
        expect(typeAhead(FRESH, 'd', 1000, TITLES, 3).match).toBe(1);
    });

    test('letters typed within a moment make one name, matched from the current row', () => {
        const first = typeAhead(FRESH, 'w', 1000, TITLES, 0);
        const second = typeAhead(first.typed, 'o', 1300, TITLES, first.match ?? 0);

        expect(second.typed.text).toBe('wo');
        expect(second.match).toBe(4);
    });

    test('a letter after a pause starts a new name', () => {
        const first = typeAhead(FRESH, 'w', 1000, TITLES, 0);

        expect(typeAhead(first.typed, 'f', 2000, TITLES, 4)).toEqual({ typed: { text: 'f', at: 2000 }, match: 2 });
    });

    test('no match leaves focus where it is, and the run goes on', () => {
        const result = typeAhead(FRESH, 'q', 1000, TITLES, 2);

        expect(result.match).toBeNull();
        expect(result.typed).toEqual({ text: 'q', at: 1000 });
    });
});

describe('treeStep', () => {
    const open = new Set(['/category/open', '/category/pinned']);
    const isOpen = (row: ShellCategory) => open.has(row.href);
    const pinned: Entry = { key: rowKey('pinned', '/category/pinned'), group: 'pinned', row: category('/category/pinned', ['/feed/p1']) };
    const pinnedFeed: Entry = { key: rowKey('feeds', '/feed/p1'), group: 'feeds', row: category('/feed/p1') };
    const folded: Entry = { key: rowKey('categories', '/category/folded'), group: 'categories', row: category('/category/folded', ['/feed/a']) };
    const opened: Entry = { key: rowKey('categories', '/category/open'), group: 'categories', row: category('/category/open', ['/feed/b', '/feed/c']) };
    const feed: Entry = { key: rowKey('feeds', '/feed/b'), group: 'feeds', row: category('/feed/b') };
    const empty: Entry = { key: rowKey('categories', '/category/empty'), group: 'categories', row: category('/category/empty') };
    const entries = [pinned, pinnedFeed, folded, opened, feed, empty];

    test('→ unfolds a folded category, then goes to its first feed', () => {
        expect(treeStep(entries, folded, true, isOpen)).toEqual({ toggle: '/category/folded' });
        expect(treeStep(entries, opened, true, isOpen)).toEqual({ focus: rowKey('feeds', '/feed/b') });
    });

    test('← folds an open category, and does nothing on a folded one', () => {
        expect(treeStep(entries, opened, false, isOpen)).toEqual({ toggle: '/category/open' });
        expect(treeStep(entries, folded, false, isOpen)).toBeNull();
    });

    test('← on a feed goes up to its category, pinned or not; → on a feed does nothing', () => {
        expect(treeStep(entries, feed, false, isOpen)).toEqual({ focus: opened.key });
        expect(treeStep(entries, pinnedFeed, false, isOpen)).toEqual({ focus: pinned.key });
        expect(treeStep(entries, feed, true, isOpen)).toBeNull();
    });

    test('Uncategorized unfolds like a category: →, then its first feed; ← from its feed goes up to it', () => {
        const inbox: Entry = { key: rowKey('built-in', '/category/uncategorized'), group: 'built-in', row: category('/category/uncategorized', ['/feed/u1', '/feed/u2']) };
        const inboxFeed: Entry = { key: rowKey('feeds', '/feed/u1'), group: 'feeds', row: category('/feed/u1') };
        const withInbox = [inbox, inboxFeed, ...entries];
        const isInboxOpen = (row: ShellCategory) => row.href === inbox.row.href;

        expect(treeStep(withInbox, inbox, true, isOpen)).toEqual({ toggle: '/category/uncategorized' });
        expect(treeStep(withInbox, inbox, true, isInboxOpen)).toEqual({ focus: rowKey('feeds', '/feed/u1') });
        expect(treeStep(withInbox, inbox, false, isInboxOpen)).toEqual({ toggle: '/category/uncategorized' });
        expect(treeStep(withInbox, inboxFeed, false, isInboxOpen)).toEqual({ focus: inbox.key });
    });

    test('a category with no feeds has nowhere to go', () => {
        expect(treeStep(entries, empty, true, isOpen)).toBeNull();
        expect(treeStep(entries, empty, false, isOpen)).toBeNull();
    });
});
