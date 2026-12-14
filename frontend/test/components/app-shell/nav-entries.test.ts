import { describe, expect, test } from 'bun:test';
import { findCurrentHref, formatCount, shellPlace, showsSectionTabs, type ShellView } from '../../../src/components/app-shell/nav-entries';

describe('findCurrentHref', () => {
    test('matches the href that is the pathname', () => {
        expect(findCurrentHref('/user', ['/user'])).toBe('/user');
    });

    test('falls back to the parent entry on a nested page', () => {
        expect(findCurrentHref('/user/saved', ['/user'])).toBe('/user');
    });

    test('picks the longest matching href', () => {
        expect(findCurrentHref('/user/c/abc/item/1', ['/user', '/user/c/abc', '/user/c'])).toBe('/user/c/abc');
    });

    test('never matches part of a segment', () => {
        expect(findCurrentHref('/username', ['/user'])).toBeNull();
    });

    test('returns null when nothing matches', () => {
        expect(findCurrentHref('/guest', ['/user', '#saved'])).toBeNull();
    });
});

describe('shellPlace', () => {
    const categories = ['/user/c/design'];

    test('marks the feed section and All items on the home page', () => {
        expect(shellPlace('/user', '/user', ['/user'], categories)).toEqual({ section: '/user', category: '/user' });
    });

    test('keeps All items marked on an article opened from it', () => {
        expect(shellPlace('/user/a/item-1', '/user', ['/user'], categories)).toEqual({ section: '/user', category: '/user' });
    });

    test('keeps the feed section and marks the category inside a category', () => {
        expect(shellPlace('/user/c/design', '/user', ['/user'], categories)).toEqual({ section: '/user', category: '/user/c/design' });
    });

    test('marks no row on the page of a category that is not listed', () => {
        expect(shellPlace('/user/c/gone', '/user', ['/user'], categories)).toEqual({ section: '/user', category: null });
    });

    test('marks the deeper section and no row on its page', () => {
        expect(shellPlace('/user/digest', '/user', ['/user', '/user/digest'], categories)).toEqual({ section: '/user/digest', category: null });
    });

    test('marks nothing on a path that only starts like the home href', () => {
        expect(shellPlace('/username', '/user', ['/user'], categories)).toEqual({ section: null, category: null });
    });
});

describe('showsSectionTabs', () => {
    const feed: ShellView = { href: '/user', label: 'Feed', icon: 'all-items' };
    const settings: ShellView = { href: '/user/settings', label: 'Settings', icon: 'manage' };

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
