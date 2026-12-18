// A reader page's error points one level up: every reader path, and the ones that aren't a page we know.

import { describe, expect, test } from 'bun:test';
import { errorWayOn, type ErrorWayOn } from '../../../../src/app/user/_lib/error-way-on';

const ALL_ITEMS = { kind: 'page', href: '/user', label: 'Go to All items' } satisfies ErrorWayOn;

describe('errorWayOn', () => {
    test('All items has no way on: Try again stands alone', () => {
        expect(errorWayOn('/user')).toBeNull();
    });

    test('a category or a feed goes to All items', () => {
        expect(errorWayOn('/user/c/cat-1')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/user/f/feed-1')).toEqual(ALL_ITEMS);
    });

    test('an article goes back to the list it was read in', () => {
        expect(errorWayOn('/user/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'all' } });
        expect(errorWayOn('/user/c/cat-1/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'category', id: 'cat-1' } });
        expect(errorWayOn('/user/f/feed-1/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'feed', id: 'feed-1' } });
    });

    test('a list whose id is "a" is still that list', () => {
        expect(errorWayOn('/user/c/a/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'category', id: 'a' } });
    });

    test('the Settings home goes to All items, a Settings section to Settings', () => {
        expect(errorWayOn('/user/settings')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/user/settings/reading')).toEqual({ kind: 'page', href: '/user/settings', label: 'Go to Settings' } satisfies ErrorWayOn);
    });

    test('a trailing slash reads the same', () => {
        expect(errorWayOn('/user/')).toBeNull();
        expect(errorWayOn('/user/c/cat-1/')).toEqual(ALL_ITEMS);
    });

    test('a path we do not know goes to All items', () => {
        expect(errorWayOn('/user/x/y/z')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/user/x/y/a/1')).toEqual(ALL_ITEMS);
    });
});
