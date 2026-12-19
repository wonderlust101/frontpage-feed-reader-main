// A reader page's error points one level up: every reader path, and the ones that aren't a page we know.

import { describe, expect, test } from 'bun:test';
import { errorWayOn, type ErrorWayOn } from '../../../../src/app/(app)/_lib/error-way-on';

const ALL_ITEMS = { kind: 'page', href: '/feed', label: 'Go to All items' } satisfies ErrorWayOn;

describe('errorWayOn', () => {
    test('All items has no way on: Try again stands alone', () => {
        expect(errorWayOn('/feed')).toBeNull();
    });

    test('a category or a feed goes to All items', () => {
        expect(errorWayOn('/c/cat-1')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/f/feed-1')).toEqual(ALL_ITEMS);
    });

    test('an article goes back to the list it was read in', () => {
        expect(errorWayOn('/feed/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'all' } });
        expect(errorWayOn('/c/cat-1/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'category', id: 'cat-1' } });
        expect(errorWayOn('/f/feed-1/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'feed', id: 'feed-1' } });
    });

    test('a list whose id is "a" is still that list', () => {
        expect(errorWayOn('/c/a/a/item-1')).toEqual({ kind: 'list', scope: { kind: 'category', id: 'a' } });
    });

    test('the Settings home goes to All items, a Settings section to Settings', () => {
        expect(errorWayOn('/settings')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/settings/reading')).toEqual({ kind: 'page', href: '/settings', label: 'Go to Settings' } satisfies ErrorWayOn);
    });

    test('a trailing slash reads the same', () => {
        expect(errorWayOn('/feed/')).toBeNull();
        expect(errorWayOn('/c/cat-1/')).toEqual(ALL_ITEMS);
    });

    test('a path we do not know goes to All items', () => {
        expect(errorWayOn('/x/y/z')).toEqual(ALL_ITEMS);
        expect(errorWayOn('/x/y/a/1')).toEqual(ALL_ITEMS);
    });
});
