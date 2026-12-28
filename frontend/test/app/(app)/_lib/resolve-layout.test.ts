// resolveLayout: which layout a page shows, and what its "Same as …" option points to, for every page in the chain.

import type { PageLayout, Preferences } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { layoutSources, possessive, resolveLayout, type LayoutSources } from '../../../../src/app/(app)/_lib/resolve-layout';
import type { ScopeIds } from '../../../../src/features/items/items-query';
import { CATEGORY_LIST, subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const SOURCES: LayoutSources = {
    allItems: 'cards',
    isAllItemsPicked: true,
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

const ALL_ITEMS = { name: 'Front Page', layout: 'cards' } as const;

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
            preferences: { preferences: { layout: odd, uncategorizedLayout: odd, isLayoutPicked: true, seen: [] } },
            categories: { categories: [{ id: 'photos', name: 'Photos', layout: odd, color: null, unreadCount: 0 }] } as never,
            subscriptions: { subscriptions: [{ feedId: 'f1', title: 'One', categoryId: 'photos', layout: odd }] } as never,
        }, 'media');

        expect(sources.allItems).toBe('list');
        expect(sources.uncategorized).toBeNull();
        expect(sources.categories[0]?.layout).toBeNull();
        expect(sources.feeds[0]?.layout).toBeNull();
        expect(resolveLayout({ kind: 'feed', id: 'f1' }, sources).layout).toBe('list');
    });
});

describe('a new reader, who has picked no layout for Front Page', () => {
    const LISTS = {
        categories: { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => (category.id === 'film' ? { ...category, layout: 'cards' as const } : category)) },
        subscriptions: { subscriptions: [...SUBSCRIPTION_LIST.subscriptions, subscription('s-film', 'f-film', 'Film Feed', 'film')] },
    };
    const NOTHING_PICKED = { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] } as Preferences;

    function shown(scope: ScopeIds, startLayout: PageLayout, preferences: Preferences | null = NOTHING_PICKED) {
        return resolveLayout(scope, layoutSources({ ...LISTS, preferences: preferences ? { preferences } : undefined }, startLayout));
    }

    test.each<PageLayout>(['media', 'list'])('Front Page and all that follows it start with %s', (start) => {
        const parent = { name: 'Front Page', layout: start };

        expect(shown({ kind: 'all' }, start)).toEqual({ layout: start, own: null, parent: null });
        expect(shown({ kind: 'category', id: 'uncategorized' }, start)).toEqual({ layout: start, own: null, parent });
        expect(shown({ kind: 'category', id: 'design' }, start)).toEqual({ layout: start, own: null, parent });
        expect(shown({ kind: 'feed', id: 'f-css' }, start)).toEqual({ layout: start, own: null, parent: { name: 'Design', layout: start } });
        expect(shown({ kind: 'feed', id: 'f-misc' }, start)).toEqual({ layout: start, own: null, parent: { name: 'Uncategorized', layout: start } });
    });

    test('a category\'s own layout still comes first, for its feeds too', () => {
        expect(shown({ kind: 'category', id: 'film' }, 'media').layout).toBe('cards');
        expect(shown({ kind: 'feed', id: 'f-film' }, 'media').layout).toBe('cards');
    });

    test('a layout they picked for Uncategorized stays, and Front Page still starts with pictures', () => {
        const preferences: Preferences = { ...NOTHING_PICKED, uncategorizedLayout: 'cards' };

        expect(shown({ kind: 'category', id: 'uncategorized' }, 'media', preferences).layout).toBe('cards');
        expect(shown({ kind: 'all' }, 'media', preferences).layout).toBe('media');
    });

    test.each<PageLayout>(['list', 'cards'])('%s, once picked, holds on every device', (layout) => {
        const picked: Preferences = { ...NOTHING_PICKED, layout, isLayoutPicked: true };

        expect(shown({ kind: 'all' }, 'media', picked).layout).toBe(layout);
        expect(shown({ kind: 'all' }, 'list', picked).layout).toBe(layout);
    });

    test('preferences that couldn\'t be read, or an older backend\'s, keep the list', () => {
        expect(shown({ kind: 'all' }, 'media', null).layout).toBe('list');
        expect(shown({ kind: 'all' }, 'media', { layout: 'list', uncategorizedLayout: null } as Preferences).layout).toBe('list');
    });
});

describe('possessive', () => {
    test('a name ending in s takes an apostrophe only', () => {
        expect(possessive('Feeds')).toBe('Feeds’');
        expect(possessive('Photos')).toBe('Photos’');
        expect(possessive('Design')).toBe('Design’s');
        expect(possessive('SOS')).toBe('SOS’');
        expect(possessive('Quiz')).toBe('Quiz’s');
    });
});
