// A reader page's error points one level up and names what failed: every reader path, and the ones we don't know.

import { describe, expect, test } from 'bun:test';
import { errorKind, errorWayOn, type ErrorWayOn } from '../../../../src/app/(app)/_lib/error-way-on';

const ALL_ITEMS = { kind: 'page', href: '/all', label: 'Go to Front Page' } satisfies ErrorWayOn;

describe('errorWayOn', () => {
    test('All Items has no way on: Try again stands alone', () => {
        expect(errorWayOn('/all')).toBeNull();
    });

    test('a category or a feed goes to All Items', () => {
        expect(errorWayOn('/category/cat-1')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/feed/feed-1')).toEqual(ALL_ITEMS);
    });

    test('an article goes back to the list it was read in', () => {
        expect(errorWayOn('/all/x7Kp2mQa')).toEqual({ kind: 'list', href: '/all', list: 'all' });
        expect<unknown>(errorWayOn('/category/tech-news/x7Kp2mQa')).toEqual({ kind: 'list', href: '/category/tech-news', list: 'category' });
        expect<unknown>(errorWayOn('/feed/the-verge/x7Kp2mQa')).toEqual({ kind: 'list', href: '/feed/the-verge', list: 'feed' });
    });

    test('an article read on Discover goes back to Discover', () => {
        expect<unknown>(errorWayOn('/discover/nasa/x7Kp2mQa')).toEqual({ kind: 'page', href: '/discover', label: 'Go to Discover' });
    });

    test('a list whose slug is "a" is still that list', () => {
        expect<unknown>(errorWayOn('/category/a/x7Kp2mQa')).toEqual({ kind: 'list', href: '/category/a', list: 'category' });
    });

    test('the Settings home goes to All Items, a Settings section to Settings', () => {
        expect(errorWayOn('/settings')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/settings/reading')).toEqual({ kind: 'page', href: '/settings', label: 'Go to Settings' } satisfies ErrorWayOn);
    });

    test('Discover goes to All Items', () => {
        expect(errorWayOn('/discover')).toEqual(ALL_ITEMS);
    });

    test('a trailing slash reads the same', () => {
        expect(errorWayOn('/all/')).toBeNull();
        expect(errorWayOn('/category/cat-1/')).toEqual(ALL_ITEMS);
    });

    test('a path we do not know goes to All Items', () => {
        expect(errorWayOn('/x/y/z')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/x/y/a/1')).toEqual(ALL_ITEMS);
    });
});

test.each([
    ['/all/x7Kp2mQa', 'article'],
    ['/category/tech-news/x7Kp2mQa', 'article'],
    ['/discover/nasa/x7Kp2mQa', 'article'],
    ['/category/tech-news', 'category'],
    ['/feed/the-verge/', 'feed'],
    ['/all', 'page'],
    ['/settings/reading', 'page'],
    ['/x/y/z', 'page'],
])('%s that fails is told as the %s', (path, kind) => {
    expect<string>(errorKind(path)).toBe(kind);
});
