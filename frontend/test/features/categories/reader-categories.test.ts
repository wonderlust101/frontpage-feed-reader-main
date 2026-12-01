// The reader's categories in the browser: how each change lands in the list, and how the list becomes sidebar entries.

import type { CategoryListResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { NO_FIELD } from '../../../src/features/categories/fields';
import {
    initReaderCategories,
    joinNames,
    leastUsedField,
    readerCategoriesReducer,
    readerShellCategories,
    type ReaderCategoriesState,
    type ReaderCategory,
} from '../../../src/features/categories/reader-categories';

function category(id: string, position: number, overrides: Partial<ReaderCategory> = {}): ReaderCategory {
    return { id, name: id.toUpperCase(), color: null, position, pinPosition: null, unread: 0, ...overrides };
}

function ready(categories: ReaderCategory[], uncategorized: { unread: number } | null = null, itemTotal = 0): ReaderCategoriesState {
    return { status: 'ready', categories, uncategorized, itemTotal };
}

const LIST: CategoryListResponse = {
    categories: [category('a', 0, { unread: 3 }), category('b', 1)],
    uncategorized: { unread: 2 },
    feeds: [],
    unreadTotal: 5,
    itemTotal: 9,
};

describe('initReaderCategories', () => {
    test('starts ready with the server list', () => {
        expect(initReaderCategories(LIST)).toEqual(ready(LIST.categories, { unread: 2 }, 9));
    });

    test('starts in the error state when the server could not answer', () => {
        expect(initReaderCategories(null)).toEqual({ status: 'error', categories: [], uncategorized: null, itemTotal: 0 });
    });
});

describe('readerCategoriesReducer', () => {
    test('a fresh list replaces everything and clears an error', () => {
        const state = readerCategoriesReducer(initReaderCategories(null), { type: 'loaded', list: LIST });

        expect(state).toEqual(ready(LIST.categories, { unread: 2 }, 9));
    });

    test('a created category goes last with no unread items', () => {
        const state = readerCategoriesReducer(ready([category('a', 0)]), { type: 'created', category: { id: 'c', name: 'C', color: 'sky', position: 1, pinPosition: null } });

        expect(state.categories.map((entry) => entry.id)).toEqual(['a', 'c']);
        expect(state.categories[1]).toEqual({ id: 'c', name: 'C', color: 'sky', position: 1, pinPosition: null, unread: 0 });
    });

    test('a rename changes only that category', () => {
        const state = readerCategoriesReducer(ready([category('a', 0), category('b', 1)]), { type: 'renamed', id: 'b', name: 'Film' });

        expect(state.categories.map((entry) => entry.name)).toEqual(['A', 'Film']);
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

        expect(entries[0]).toEqual({ href: '/user/c/uncategorized', name: 'Uncategorized', color: NO_FIELD.color, count: 4, icon: 'empty-inbox' });
        expect(entries[1]?.href).toBe('/user/c/a');
    });

    test('leaves Uncategorized out when every feed has a category', () => {
        expect(readerShellCategories(ready([category('a', 0)])).map((entry) => entry.href)).toEqual(['/user/c/a']);
    });

    test('draws a category without a colour on the No color field', () => {
        const [entry] = readerShellCategories(ready([category('a', 0, { unread: 7 })]));

        expect(entry).toEqual({ href: '/user/c/a', name: 'A', color: NO_FIELD.color, count: 7 });
    });

    test('draws a coloured category on its field', () => {
        const [entry] = readerShellCategories(ready([category('a', 0, { color: 'sky' })]));

        expect(entry?.color).toBe('var(--color-field-sky)');
    });
});

describe('leastUsedField', () => {
    test('starts on Coral, never Lemon, which marks All items', () => {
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

describe('joinNames', () => {
    test.each([
        [[], ''],
        [['Design'], 'Design'],
        [['Design', 'Music'], 'Design and Music'],
        [['Design', 'Music', 'Trips'], 'Design, Music and Trips'],
    ])('joins %p as %p', (names, joined) => {
        expect(joinNames(names)).toBe(joined);
    });
});
