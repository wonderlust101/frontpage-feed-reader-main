import { describe, expect, test } from 'bun:test';
import { backTarget } from '../../../../src/app/(app)/_lib/settings-back';

const LISTS = {
    categories: [
        { id: 'c-photos', slug: 'photos', name: 'Photos', color: 'coral' },
        { id: 'c-plain', slug: 'plain', name: 'Plain', color: null },
    ],
    feeds: [
        { feedId: 'f1', slug: 'magnum', title: 'Magnum', categoryId: 'c-photos' },
        { feedId: 'f2', slug: 'loose-feed', title: 'Loose feed', categoryId: null },
    ],
};

const ALL_ITEMS = { href: '/all', label: 'Front Page', color: null };

// The target with its href read as a plain string, so the expected values can be written as text.
function back(path: string): { href: string; label: string; color: string | null } {
    return backTarget(path, LISTS);
}

describe('backTarget', () => {
    test('All Items, by name and with no dot', () => {
        expect(back('/all')).toEqual(ALL_ITEMS);
    });

    test('a category, by name with its field as the dot', () => {
        expect(back('/category/photos')).toEqual({ href: '/category/photos', label: 'Photos', color: 'var(--color-field-coral)' });
    });

    test('a category with no colour keeps the No color dot, as its sidebar row does', () => {
        expect(back('/category/plain')).toEqual({ href: '/category/plain', label: 'Plain', color: 'var(--color-field-none)' });
    });

    test('Uncategorized, by name with no dot', () => {
        expect(back('/category/uncategorized')).toEqual({ href: '/category/uncategorized', label: 'Uncategorized', color: null });
    });

    test('a feed, by its title with its category\'s dot; an unfiled feed has none', () => {
        expect(back('/feed/magnum')).toEqual({ href: '/feed/magnum', label: 'Magnum', color: 'var(--color-field-coral)' });
        expect(back('/feed/loose-feed')).toEqual({ href: '/feed/loose-feed', label: 'Loose feed', color: null });
    });

    test('an open article goes back to itself by its title, with its list\'s dot', () => {
        const articleTitle = (scope: { kind: string; id?: string }, shortId: string) => (scope.kind === 'category' && scope.id === 'c-photos' && shortId === 'i1' ? 'Light at dusk' : undefined);

        expect(backTarget('/category/photos/i1', { ...LISTS, articleTitle }).label).toBe('Light at dusk');
    });

    test('an article whose title is not at hand is "the article"', () => {
        expect(back('/all/i1')).toEqual({ href: '/all/i1', label: 'the article', color: null });
        expect(back('/category/photos/i1')).toEqual({ href: '/category/photos/i1', label: 'the article', color: 'var(--color-field-coral)' });
        expect(backTarget('/all/i2', { ...LISTS, articleTitle: () => '' }).label).toBe('the article');
    });

    test('a list renamed while in Settings: found by the id the shell remembered, at its new address', () => {
        const renamed = { ...LISTS, categories: LISTS.categories.map((entry) => (entry.id === 'c-photos' ? { ...entry, slug: 'pictures', name: 'Pictures' } : entry)) };
        const remembered = { kind: 'category' as const, id: 'c-photos', slug: 'photos' };

        expect<unknown>(backTarget('/category/photos', renamed, remembered)).toEqual({ href: '/category/pictures', label: 'Pictures', color: 'var(--color-field-coral)' });
        expect<string>(backTarget('/category/photos/i1', renamed, remembered).href).toBe('/category/pictures/i1');
    });

    test('a remembered list for another address is not used', () => {
        const renamed = { ...LISTS, categories: LISTS.categories.map((entry) => (entry.id === 'c-photos' ? { ...entry, slug: 'pictures' } : entry)) };

        expect<unknown>(backTarget('/category/photos', renamed, { kind: 'category', id: 'c-photos', slug: 'snaps' })).toEqual(ALL_ITEMS);
        expect<unknown>(backTarget('/category/photos', renamed, { kind: 'feed', id: 'c-photos', slug: 'photos' })).toEqual(ALL_ITEMS);
    });

    test('a list the reader no longer has falls back to All Items', () => {
        expect(back('/category/deleted')).toEqual(ALL_ITEMS);
        expect(back('/feed/gone')).toEqual(ALL_ITEMS);
        // An id where the slug goes names no list.
        expect(back('/feed/f1')).toEqual(ALL_ITEMS);
        expect(back('/category/deleted/i1')).toEqual(ALL_ITEMS);
    });

    test('Discover goes back to Discover, and an article read there to itself', () => {
        expect(back('/discover')).toEqual({ href: '/discover', label: 'Discover', color: null });
        expect(back('/discover/magnum/x7Kp2mQa')).toEqual({ href: '/discover/magnum/x7Kp2mQa', label: 'the article', color: null });
    });

    test('a path that is no reader page falls back to All Items', () => {
        expect(back('/settings')).toEqual(ALL_ITEMS);
        expect(back('/elsewhere')).toEqual(ALL_ITEMS);
    });
});
