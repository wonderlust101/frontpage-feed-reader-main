import { describe, expect, test } from 'bun:test';
import { findCurrentHref, formatCount, shellPlace, showsSectionTabs, type ShellView } from '../../../src/components/app-shell/nav-entries';

describe('findCurrentHref', () => {
    test('matches the href that is the pathname', () => {
        expect(findCurrentHref('/all', ['/all'])).toBe('/all');
    });

    test('falls back to the parent entry on a nested page', () => {
        expect(findCurrentHref('/all/x7Kp2mQa', ['/all'])).toBe('/all');
    });

    test('picks the longest matching href', () => {
        expect(findCurrentHref('/category/abc/item/1', ['/all', '/category/abc', '/c'])).toBe('/category/abc');
    });

    test('never matches part of a segment', () => {
        expect(findCurrentHref('/allowed', ['/all'])).toBeNull();
    });

    test('returns null when nothing matches', () => {
        expect(findCurrentHref('/guest', ['/all', '#saved'])).toBeNull();
    });
});

describe('shellPlace', () => {
    const categories = ['/category/design'];

    test('marks the feed section and All items on the home page', () => {
        expect(shellPlace('/all', '/all', ['/all'], categories)).toEqual({ section: '/all', category: '/all' });
    });

    test('keeps All items marked on an article opened from it', () => {
        expect(shellPlace('/all/item-1', '/all', ['/all'], categories)).toEqual({ section: '/all', category: '/all' });
    });

    test('keeps the feed section and marks the category inside a category', () => {
        expect(shellPlace('/category/design', '/all', ['/all'], categories)).toEqual({ section: '/all', category: '/category/design' });
    });

    test('counts a feed page, and an article read in a category, as the feed section', () => {
        expect(shellPlace('/feed/f-css', '/all', ['/all', '/settings'], categories)).toEqual({ section: '/all', category: null });
        expect(shellPlace('/category/design/item-1', '/all', ['/all', '/settings'], categories)).toEqual({ section: '/all', category: '/category/design' });
    });

    test('marks no row on the page of a category that is not listed', () => {
        expect(shellPlace('/category/gone', '/all', ['/all'], categories)).toEqual({ section: '/all', category: null });
    });

    test('marks the deeper section and no row on its page', () => {
        expect(shellPlace('/feed/digest', '/all', ['/all', '/feed/digest'], categories)).toEqual({ section: '/feed/digest', category: null });
    });

    test('marks nothing on a path that only starts like the home href', () => {
        expect(shellPlace('/feedback', '/all', ['/all'], categories)).toEqual({ section: null, category: null });
    });
});

describe('showsSectionTabs', () => {
    const feed: ShellView = { href: '/all', label: 'Feed', icon: 'all-items' };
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
