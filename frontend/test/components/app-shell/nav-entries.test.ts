import { describe, expect, test } from 'bun:test';
import { findCurrentHref, formatCount, shellPlace, showsSectionTabs, type ShellView } from '../../../src/components/app-shell/nav-entries';

describe('findCurrentHref', () => {
    test('matches the href that is the pathname', () => {
        expect(findCurrentHref('/feed', ['/feed'])).toBe('/feed');
    });

    test('falls back to the parent entry on a nested page', () => {
        expect(findCurrentHref('/feed/saved', ['/feed'])).toBe('/feed');
    });

    test('picks the longest matching href', () => {
        expect(findCurrentHref('/c/abc/item/1', ['/feed', '/c/abc', '/c'])).toBe('/c/abc');
    });

    test('never matches part of a segment', () => {
        expect(findCurrentHref('/feedback', ['/feed'])).toBeNull();
    });

    test('returns null when nothing matches', () => {
        expect(findCurrentHref('/guest', ['/feed', '#saved'])).toBeNull();
    });
});

describe('shellPlace', () => {
    const categories = ['/c/design'];

    test('marks the feed section and All items on the home page', () => {
        expect(shellPlace('/feed', '/feed', ['/feed'], categories)).toEqual({ section: '/feed', category: '/feed' });
    });

    test('keeps All items marked on an article opened from it', () => {
        expect(shellPlace('/feed/a/item-1', '/feed', ['/feed'], categories)).toEqual({ section: '/feed', category: '/feed' });
    });

    test('keeps the feed section and marks the category inside a category', () => {
        expect(shellPlace('/c/design', '/feed', ['/feed'], categories)).toEqual({ section: '/feed', category: '/c/design' });
    });

    test('counts a feed page, and an article read in a category, as the feed section', () => {
        expect(shellPlace('/f/f-css', '/feed', ['/feed', '/settings'], categories)).toEqual({ section: '/feed', category: null });
        expect(shellPlace('/c/design/a/item-1', '/feed', ['/feed', '/settings'], categories)).toEqual({ section: '/feed', category: '/c/design' });
    });

    test('marks no row on the page of a category that is not listed', () => {
        expect(shellPlace('/c/gone', '/feed', ['/feed'], categories)).toEqual({ section: '/feed', category: null });
    });

    test('marks the deeper section and no row on its page', () => {
        expect(shellPlace('/feed/digest', '/feed', ['/feed', '/feed/digest'], categories)).toEqual({ section: '/feed/digest', category: null });
    });

    test('marks nothing on a path that only starts like the home href', () => {
        expect(shellPlace('/feedback', '/feed', ['/feed'], categories)).toEqual({ section: null, category: null });
    });
});

describe('showsSectionTabs', () => {
    const feed: ShellView = { href: '/feed', label: 'Feed', icon: 'all-items' };
    const settings: ShellView = { href: '/settings', label: 'Settings', icon: 'manage' };

    test('hides the tabs while Feed is the only section, since it would repeat All items', () => {
        expect(showsSectionTabs([feed])).toBe(false);
    });

    test('shows them as soon as a second section ships', () => {
        expect(showsSectionTabs([feed, settings])).toBe(true);
    });
});

describe('formatCount', () => {
    test.each([undefined, null, 0])('shows nothing for %p', (count) => {
        expect(formatCount(count)).toBeNull();
    });

    test.each([
        [1, '1'],
        [99, '99'],
        [100, '99+'],
        [1234, '99+'],
    ])('shows %p as %p', (count, shown) => {
        expect(formatCount(count)).toBe(shown);
    });
});
