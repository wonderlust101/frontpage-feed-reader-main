// The reader's categories in the browser: how each change lands in the list, and how the list becomes sidebar entries.

import type { CategoryListResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { NO_FIELD } from '../../../src/features/categories/fields';
import { readerCategoryHref } from '../../../src/lib/routes';
import {
    isNameTaken,
    leastUsedField,
    movedOrder,
    readerCategoriesReducer,
    readerShellCategories,
    type ReaderCategory,
} from '../../../src/features/categories/reader-categories';

// isNameTaken takes any list with ids and names.
const NAMED = { categories: [{ id: 'frontend', slug: 'frontend', name: 'Frontend' }, { id: 'design', slug: 'design', name: 'Design' }] };

function category(id: string, position: number, overrides: Partial<ReaderCategory> = {}): ReaderCategory {
    return { id, slug: id, name: id.toUpperCase(), color: null, position, pinPosition: null, layout: null, unread: 0, ...overrides };
}

function ready(categories: ReaderCategory[], uncategorized: { unread: number } | null = null): CategoryListResponse {
    return { categories, uncategorized, feeds: [], unreadTotal: 0, itemTotal: 0 };
}

describe('movedOrder', () => {
    test.each([
        ['up', ['a', 'c', 'b', 'd']],
        ['down', ['a', 'b', 'd', 'c']],
        ['top', ['c', 'a', 'b', 'd']],
        ['bottom', ['a', 'b', 'd', 'c']],
    ] as const)('moves a category %s', (move, expected) => {
        expect(movedOrder(['a', 'b', 'c', 'd'], 'c', move)).toEqual([...expected]);
    });

    test('a drop places it at that index, and the same place or one past the end changes nothing', () => {
        expect(movedOrder(['a', 'b', 'c', 'd'], 'd', 1)).toEqual(['a', 'd', 'b', 'c']);
        expect(movedOrder(['a', 'b', 'c', 'd'], 'a', 2)).toEqual(['b', 'c', 'a', 'd']);
        expect(movedOrder(['a', 'b', 'c', 'd'], 'b', 1)).toEqual(['a', 'b', 'c', 'd']);
        expect(movedOrder(['a', 'b', 'c', 'd'], 'b', 4)).toEqual(['a', 'b', 'c', 'd']);
    });

    test('among some ids, it moves past the others, which keep their places', () => {
        const ids = ['a', 'pinned', 'b', 'c'];
        const shown = new Set(['a', 'b', 'c']);

        expect(movedOrder(ids, 'b', 'up', shown)).toEqual(['b', 'pinned', 'a', 'c']);
        expect(movedOrder(ids, 'a', 'bottom', shown)).toEqual(['b', 'pinned', 'c', 'a']);
        expect(movedOrder(ids, 'a', 'up', shown)).toBe(ids);
    });

    test('at the end it would leave, or for an unknown id, the order is unchanged', () => {
        const ids = ['a', 'b'];

        expect([movedOrder(ids, 'a', 'up'), movedOrder(ids, 'b', 'bottom'), movedOrder(ids, 'x', 'top')]).toEqual([ids, ids, ids]);
    });
});

describe('readerCategoriesReducer', () => {
    test('a reorder renumbers positions in the new order', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('b', 1), category('c', 2)]), { type: 'reordered', ids: ['c', 'a', 'b'] });

        expect(state.categories.map((entry) => [entry.id, entry.position])).toEqual([
            ['c', 0],
            ['a', 1],
            ['b', 2],
        ]);
    });

    test('a failed reorder rolls back only while the attempted order still shows', () => {
        const attempted = readerCategoriesReducer(ready([category('a', 0), category('b', 1)]), { type: 'reordered', ids: ['b', 'a'] });
        const failure = { type: 'reorderFailed' as const, attempted: ['b', 'a'], previous: ['a', 'b'] };

        expect(readerCategoriesReducer(attempted, failure).categories.map((entry) => entry.id)).toEqual(['a', 'b']);

        const newer = readerCategoriesReducer(ready([category('a', 0), category('b', 1), category('c', 2)]), { type: 'reordered', ids: ['c', 'b', 'a'] });

        expect(readerCategoriesReducer(newer, { ...failure, attempted: ['b', 'a', 'c'], previous: ['a', 'b', 'c'] })).toBe(newer);
    });

    test('placed pins change only the categories named', () => {
        const state = readerCategoriesReducer(ready([category('a', 0, { pinPosition: 4 }), category('b', 1)]), {
            type: 'pinsPlaced',
            placements: [
                { id: 'b', pinPosition: 5 },
                { id: 'x', pinPosition: 6 },
            ],
        });

        expect(state.categories.map((entry) => entry.pinPosition)).toEqual([4, 5]);
    });

    test('a created category goes last with no unread items', () => {
        const state = readerCategoriesReducer(ready([category('a', 0)]), { type: 'created', category: { id: 'c', slug: 'c', name: 'C', color: 'sky', position: 1, pinPosition: null, layout: null } });

        expect(state.categories.map((entry) => entry.id)).toEqual(['a', 'c']);
        expect(state.categories[1]).toEqual({ id: 'c', slug: 'c', name: 'C', color: 'sky', position: 1, pinPosition: null, layout: null, unread: 0 });
    });

    test('a rename changes only that category', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('b', 1)]), { type: 'renamed', id: 'b', name: 'Film' });

        expect(state.categories.map((entry) => entry.name)).toEqual(['A', 'Film']);
    });

    test("a rename's answer applies only while the attempted name still shows", () => {
        const attempted = readerCategoriesReducer(ready([category('a', 0)]), { type: 'renamed', id: 'a', name: 'B' });
        const newer = readerCategoriesReducer(attempted, { type: 'renamed', id: 'a', name: 'C' });

        expect(readerCategoriesReducer(attempted, { type: 'renameSettled', id: 'a', attempted: 'B', name: 'A' }).categories[0]?.name).toBe('A');
        expect(readerCategoriesReducer(newer, { type: 'renameSettled', id: 'a', attempted: 'B', name: 'A' })).toBe(newer);
    });

    test("a saved rename takes the server's slug, so the page's address can follow it", () => {
        const attempted = readerCategoriesReducer(ready([category('a', 0)]), { type: 'renamed', id: 'a', name: 'Tech News' });

        expect(readerCategoriesReducer(attempted, { type: 'renameSettled', id: 'a', attempted: 'Tech News', name: 'Tech News', slug: 'tech-news' }).categories[0]).toMatchObject({
            name: 'Tech News',
            slug: 'tech-news',
        });
    });

    test('a recolour changes only that category', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('b', 1)]), { type: 'recolored', id: 'a', color: 'coral' });

        expect(state.categories.map((entry) => entry.color)).toEqual(['coral', null]);
    });

    test('a failed recolour puts the old colour back', () => {
        const state = readerCategoriesReducer(ready([category('a', 0, { color: 'coral' })]), {
            type: 'recolorFailed',
            id: 'a',
            attempted: 'coral',
            previous: 'sky',
        });

        expect(state.categories[0]?.color).toBe('sky');
    });

    test('a failed recolour leaves a newer pick alone', () => {
        const state = readerCategoriesReducer(ready([category('a', 0, { color: 'leaf' })]), {
            type: 'recolorFailed',
            id: 'a',
            attempted: 'coral',
            previous: 'sky',
        });

        expect(state.categories[0]?.color).toBe('leaf');
    });

    test('a removed category leaves the list', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('b', 1)]), { type: 'removed', id: 'a' });

        expect(state.categories.map((entry) => entry.id)).toEqual(['b']);
    });

    test('a reinserted category goes back into its place', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('c', 2)]), { type: 'reinserted', category: category('b', 1) });

        expect(state.categories.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    });

    test('a reinserted category that is already there is replaced, not duplicated', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('b', 1)]), {
            type: 'reinserted',
            category: category('a', 0, { name: 'Back' }),
        });

        expect(state.categories.map((entry) => entry.name)).toEqual(['Back', 'B']);
    });

    test('categories at the same position sort by id, as the server does', () => {
        const state = readerCategoriesReducer(ready([category('a', 1), category('c', 1)]), { type: 'reinserted', category: category('b', 1) });

        expect(state.categories.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    });

    test('moved feeds add their unread items to Uncategorized', () => {
        const state = readerCategoriesReducer(ready([], { unread: 2 }), { type: 'feedsMoved', unread: 3 });

        expect(state.uncategorized).toEqual({ unread: 5 });
    });

    test('moved feeds create Uncategorized when there was none', () => {
        const state = readerCategoriesReducer(ready([]), { type: 'feedsMoved', unread: 0 });

        expect(state.uncategorized).toEqual({ unread: 0 });
    });
});

describe('readerShellCategories', () => {
    test('puts Uncategorized first, with its icon and count', () => {
        const entries = readerShellCategories(ready([category('a', 0)], { unread: 4 }));

        expect(entries[0]).toEqual({ id: 'uncategorized', href: readerCategoryHref('uncategorized'), name: 'Uncategorized', color: NO_FIELD.color, count: 4, icon: 'empty-inbox' });
        expect(entries[1]?.href).toBe(readerCategoryHref('a'));
    });

    test('leaves Uncategorized out when every feed has a category', () => {
        expect(readerShellCategories(ready([category('a', 0)])).map((entry) => entry.href)).toEqual([readerCategoryHref('a')]);
    });

    test('draws a category without a colour on the No color field', () => {
        const [entry] = readerShellCategories(ready([category('a', 0, { unread: 7 })]));

        expect(entry).toEqual({ id: 'a', href: readerCategoryHref('a'), name: 'A', color: NO_FIELD.color, count: 7 });
    });

    test('draws a coloured category on its field', () => {
        const [entry] = readerShellCategories(ready([category('a', 0, { color: 'sky' })]));

        expect(entry?.color).toBe('var(--color-field-sky)');
    });
});

describe('leastUsedField', () => {
    test('starts on Coral, never Lemon, which marks All Items', () => {
        expect(leastUsedField([])).toBe('coral');
        expect(leastUsedField(['coral', 'sky', 'leaf', 'lilac', 'tangerine', 'aqua', 'rose'])).toBe('coral');
    });

    test('skips colors already in use, ignoring No color', () => {
        expect(leastUsedField(['coral', null, 'none', 'sky'])).toBe('leaf');
    });

    test('once every color is used, picks the one used least', () => {
        expect(leastUsedField(['coral', 'sky', 'leaf', 'lilac', 'tangerine', 'aqua', 'rose', 'coral'])).toBe('sky');
    });
});

describe('isNameTaken', () => {
    test('matches another category ignoring case and spaces', () => {
        expect(isNameTaken(NAMED, '  design ')).toBe(true);
        // "é" as one letter, and as an e with its accent after it.
        expect(isNameTaken({ categories: [{ id: 'cafe', name: 'Caf\u00e9' }] }, 'cafe\u0301')).toBe(true);
    });

    test('ignores the category being renamed', () => {
        expect(isNameTaken(NAMED, 'DESIGN', 'design')).toBe(false);
    });

    test('is false for a new name', () => {
        expect(isNameTaken(NAMED, 'Football')).toBe(false);
    });
});

describe('unread counts after read marks', () => {
    // Design (f1, f2) with 5 unread, Uncategorized (f3) with 2, 7 in all.
    function counted(): CategoryListResponse {
        return {
            categories: [category('design', 0, { unread: 5 })],
            uncategorized: { unread: 2 },
            feeds: [{ feedId: 'f1', unread: 3 }, { feedId: 'f2', unread: 2 }, { feedId: 'f3', unread: 2 }],
            unreadTotal: 7,
            itemTotal: 40,
        };
    }

    test('a shift moves the feed, its category and the total', () => {
        const state = readerCategoriesReducer(counted(), { type: 'unreadShifted', shifts: [{ feedId: 'f1', categoryId: 'design', by: -2 }, { feedId: 'f3', categoryId: null, by: 1 }] });

        expect(state.feeds).toEqual([{ feedId: 'f1', unread: 1 }, { feedId: 'f2', unread: 2 }, { feedId: 'f3', unread: 3 }]);
        expect(state.categories[0]?.unread).toBe(3);
        expect(state.uncategorized).toEqual({ unread: 3 });
        expect(state.unreadTotal).toBe(6);
    });

    test("the server's count replaces the guess by the difference, wherever the feed's category is", () => {
        const guessed = readerCategoriesReducer(counted(), { type: 'unreadShifted', shifts: [{ feedId: 'f1', categoryId: 'design', by: -1 }] });
        const state = readerCategoriesReducer(guessed, { type: 'unreadCounted', feeds: [{ feedId: 'f1', categoryId: 'design', unread: 0 }] });

        expect(state.feeds[0]).toEqual({ feedId: 'f1', unread: 0 });
        expect(state.categories[0]?.unread).toBe(2);
        expect(state.unreadTotal).toBe(4);
    });

    test('a feed the reader no longer follows, or no change at all, leaves the list as it was', () => {
        const state = counted();

        expect(readerCategoriesReducer(state, { type: 'unreadCounted', feeds: [{ feedId: 'gone', categoryId: null, unread: 9 }] })).toBe(state);
        expect(readerCategoriesReducer(state, { type: 'unreadShifted', shifts: [{ feedId: 'f1', categoryId: 'design', by: 0 }] })).toBe(state);
    });

    test('a count never goes below 0', () => {
        const state = readerCategoriesReducer(counted(), { type: 'unreadShifted', shifts: [{ feedId: 'f2', categoryId: 'design', by: -9 }] });

        expect(state.feeds[1]?.unread).toBe(0);
        expect(state.categories[0]?.unread).toBe(0);
        expect(state.unreadTotal).toBe(0);
    });
});
