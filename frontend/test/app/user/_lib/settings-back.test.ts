import { describe, expect, test } from 'bun:test';
import { backTarget } from '../../../../src/app/user/_lib/settings-back';

const LISTS = {
    categories: [
        { id: 'photos', name: 'Photos', color: 'coral' },
        { id: 'plain', name: 'Plain', color: null },
    ],
    feeds: [
        { feedId: 'f1', title: 'Magnum', categoryId: 'photos' },
        { feedId: 'f2', title: 'Loose feed', categoryId: null },
    ],
};

const ALL_ITEMS = { href: '/user', label: 'All items', color: null };

// The target with its href read as a plain string, so the expected values can be written as text.
function back(path: string): { href: string; label: string; color: string | null } {
    return backTarget(path, LISTS);
}

describe('backTarget', () => {
    test('All items, by name and with no dot', () => {
        expect(back('/user')).toEqual(ALL_ITEMS);
    });

    test('a category, by name with its field as the dot', () => {
        expect(back('/user/c/photos')).toEqual({ href: '/user/c/photos', label: 'Photos', color: 'var(--color-field-coral)' });
    });

    test('a category with no colour keeps the No color dot, as its sidebar row does', () => {
        expect(back('/user/c/plain')).toEqual({ href: '/user/c/plain', label: 'Plain', color: 'var(--color-field-none)' });
    });

    test('Uncategorized, by name with no dot', () => {
        expect(back('/user/c/uncategorized')).toEqual({ href: '/user/c/uncategorized', label: 'Uncategorized', color: null });
    });

    test('a feed, by its title with its category\'s dot; an unfiled feed has none', () => {
        expect(back('/user/f/f1')).toEqual({ href: '/user/f/f1', label: 'Magnum', color: 'var(--color-field-coral)' });
        expect(back('/user/f/f2')).toEqual({ href: '/user/f/f2', label: 'Loose feed', color: null });
    });

    test('an open article goes back to itself by its title, with its list\'s dot', () => {
        const articleTitle = (scope: { kind: string; id?: string }, itemId: string) => (scope.kind === 'category' && scope.id === 'photos' && itemId === 'i1' ? 'Light at dusk' : undefined);

        expect(backTarget('/user/c/photos/a/i1', { ...LISTS, articleTitle })).toEqual({ href: '/user/c/photos/a/i1', label: 'Light at dusk', color: 'var(--color-field-coral)' });
    });

    test('an article whose title is not at hand is "the article"', () => {
        expect(back('/user/a/i1')).toEqual({ href: '/user/a/i1', label: 'the article', color: null });
        expect(back('/user/c/photos/a/i1')).toEqual({ href: '/user/c/photos/a/i1', label: 'the article', color: 'var(--color-field-coral)' });
        expect(backTarget('/user/a/i2', { ...LISTS, articleTitle: () => '' }).label).toBe('the article');
    });

    test('a list the reader no longer has falls back to All items', () => {
        expect(back('/user/c/deleted')).toEqual(ALL_ITEMS);
        expect(back('/user/f/gone')).toEqual(ALL_ITEMS);
        expect(back('/user/c/deleted/a/i1')).toEqual(ALL_ITEMS);
    });

    test('a path that is no reader page falls back to All items', () => {
        expect(back('/user/settings')).toEqual(ALL_ITEMS);
        expect(back('/elsewhere')).toEqual(ALL_ITEMS);
    });
});
