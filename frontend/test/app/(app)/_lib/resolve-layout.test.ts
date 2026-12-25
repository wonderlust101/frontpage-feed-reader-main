// resolveLayout: which layout a page shows, and what its "Same as …" option points to, for every page in the chain.

import { describe, expect, test } from 'bun:test';
import { layoutName, layoutSources, possessive, resolveLayout, type LayoutSources } from '../../../../src/app/(app)/_lib/resolve-layout';

const SOURCES: LayoutSources = {
    allItems: 'cards',
    uncategorized: null,
    categories: [
        { id: 'photos', name: 'Photos', layout: 'media' },
        { id: 'design', name: 'Design', layout: null },
    ],
    feeds: [
        { feedId: 'f-inherit', title: 'Inherits', categoryId: 'photos', layout: null },
        { feedId: 'f-own', title: 'Own', categoryId: 'photos', layout: 'list' },
        { feedId: 'f-moved', title: 'Moved', categoryId: 'design', layout: null },
        { feedId: 'f-loose', title: 'Loose', categoryId: null, layout: null },
    ],
};

const ALL_ITEMS = { name: 'All Items', layout: 'cards' } as const;

describe('resolveLayout', () => {
    test('All Items uses the reader preference and has no parent', () => {
        expect(resolveLayout({ kind: 'all' }, SOURCES)).toEqual({ layout: 'cards', own: 'cards', parent: null });
    });

    test('a category with its own layout shows it, under All Items', () => {
        expect(resolveLayout({ kind: 'category', id: 'photos' }, SOURCES)).toEqual({ layout: 'media', own: 'media', parent: ALL_ITEMS });
    });

    test('a category with none inherits All Items', () => {
        expect(resolveLayout({ kind: 'category', id: 'design' }, SOURCES)).toEqual({ layout: 'cards', own: null, parent: ALL_ITEMS });
    });

    test('Uncategorized with none inherits All Items', () => {
        expect(resolveLayout({ kind: 'category', id: 'uncategorized' }, SOURCES)).toEqual({ layout: 'cards', own: null, parent: ALL_ITEMS });
    });

    test('an uncategorized feed inherits Uncategorized when it has a layout', () => {
        const sources = { ...SOURCES, uncategorized: 'list' } as const;

        expect(resolveLayout({ kind: 'feed', id: 'f-loose' }, sources)).toEqual({ layout: 'list', own: null, parent: { name: 'Uncategorized', layout: 'list' } });
    });

    test('a feed with none inherits its category (AC-14)', () => {
        expect(resolveLayout({ kind: 'feed', id: 'f-inherit' }, SOURCES)).toEqual({ layout: 'media', own: null, parent: { name: 'Photos', layout: 'media' } });
    });

    test('a feed with its own layout shows it, with its category as the parent', () => {
        expect(resolveLayout({ kind: 'feed', id: 'f-own' }, SOURCES)).toEqual({ layout: 'list', own: 'list', parent: { name: 'Photos', layout: 'media' } });
    });

    test('a feed moved to another category follows the new one', () => {
        expect(resolveLayout({ kind: 'feed', id: 'f-moved' }, SOURCES)).toEqual({ layout: 'cards', own: null, parent: { name: 'Design', layout: 'cards' } });
    });

    test('an unknown feed or category falls back to All Items without throwing', () => {
        expect(resolveLayout({ kind: 'feed', id: 'nope' }, SOURCES)).toEqual({ layout: 'cards', own: null, parent: ALL_ITEMS });
        expect(resolveLayout({ kind: 'category', id: 'nope' }, SOURCES)).toEqual({ layout: 'cards', own: null, parent: ALL_ITEMS });
    });
});

describe('layoutSources', () => {
    // A layout this build doesn't know (a newer API's, during a deploy) must never reach the views' lookup.
    test('an unknown layout counts as none, and on All Items as List', () => {
        const odd = 'grid' as never;
        const sources = layoutSources({
            preferences: { preferences: { layout: odd, uncategorizedLayout: odd } },
            categories: { categories: [{ id: 'photos', name: 'Photos', layout: odd, color: null, unreadCount: 0 }] } as never,
            subscriptions: { subscriptions: [{ feedId: 'f1', title: 'One', categoryId: 'photos', layout: odd }] } as never,
        });

        expect(sources.allItems).toBe('list');
        expect(sources.uncategorized).toBeNull();
        expect(sources.categories[0]?.layout).toBeNull();
        expect(sources.feeds[0]?.layout).toBeNull();
        expect(resolveLayout({ kind: 'feed', id: 'f1' }, sources).layout).toBe('list');
    });
});

describe('layoutName and possessive', () => {
    test('names each layout', () => {
        expect([layoutName('list'), layoutName('media'), layoutName('cards')]).toEqual(['List', 'Media', 'Cards']);
    });

    test('a name ending in s takes an apostrophe only', () => {
        expect(possessive('All Items')).toBe("All Items'");
        expect(possessive('Photos')).toBe("Photos'");
        expect(possessive('Design')).toBe("Design's");
        expect(possessive('SOS')).toBe("SOS'");
        expect(possessive('Quiz')).toBe("Quiz's");
    });
});
