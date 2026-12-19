import { describe, expect, test } from 'bun:test';
import { backTarget } from '../../../../src/app/(app)/_lib/settings-back';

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

const ALL_ITEMS = { href: '/feed', label: 'All items', color: null };

// The target with its href read as a plain string, so the expected values can be written as text.
function back(path: string): { href: string; label: string; color: string | null } {
    return backTarget(path, LISTS);
}

describe('backTarget', () => {
    test('All items, by name and with no dot', () => {
        expect(back('/feed')).toEqual(ALL_ITEMS);
    });

    test('a category, by name with its field as the dot', () => {
        expect(back('/c/photos')).toEqual({ href: '/c/photos', label: 'Photos', color: 'var(--color-field-coral)' });
    });

    test('a category with no colour keeps the No color dot, as its sidebar row does', () => {
        expect(back('/c/plain')).toEqual({ href: '/c/plain', label: 'Plain', color: 'var(--color-field-none)' });
    });

    test('Uncategorized, by name with no dot', () => {
        expect(back('/c/uncategorized')).toEqual({ href: '/c/uncategorized', label: 'Uncategorized', color: null });
    });

    test('a feed, by its title with its category\'s dot; an unfiled feed has none', () => {
        expect(back('/f/f1')).toEqual({ href: '/f/f1', label: 'Magnum', color: 'var(--color-field-coral)' });
        expect(back('/f/f2')).toEqual({ href: '/f/f2', label: 'Loose feed', color: null });
    });

    test('an open article goes back to itself by its title, with its list\'s dot', () => {
        const articleTitle = (scope: { kind: string; id?: string }, itemId: string) => (scope.kind === 'category' && scope.id === 'photos' && itemId === 'i1' ? 'Light at dusk' : undefined);

        expect(backTarget('/c/photos/a/i1', { ...LISTS, articleTitle }).label).toBe('Light at dusk');
    });

    test('an article whose title is not at hand is "the article"', () => {
        expect(back('/feed/a/i1')).toEqual({ href: '/feed/a/i1', label: 'the article', color: null });
        expect(back('/c/photos/a/i1')).toEqual({ href: '/c/photos/a/i1', label: 'the article', color: 'var(--color-field-coral)' });
        expect(backTarget('/feed/a/i2', { ...LISTS, articleTitle: () => '' }).label).toBe('the article');
    });

    test('a list the reader no longer has falls back to All items', () => {
        expect(back('/c/deleted')).toEqual(ALL_ITEMS);
        expect(back('/f/gone')).toEqual(ALL_ITEMS);
        expect(back('/c/deleted/a/i1')).toEqual(ALL_ITEMS);
    });

    test('a path that is no reader page falls back to All items', () => {
        expect(back('/settings')).toEqual(ALL_ITEMS);
        expect(back('/elsewhere')).toEqual(ALL_ITEMS);
    });
});
