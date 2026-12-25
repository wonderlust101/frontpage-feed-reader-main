// emptyKind: which empty state a list with no articles shows, from its scope, the reader's subscriptions and the
// "Unread" filter: what the page holds comes first, caught up only where it has feeds.

import { UNCATEGORIZED } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { emptyKind, guestEmptyKind } from '../../../../src/app/(app)/_lib/empty-kind';
import { subscription } from '../../../helpers/reader';

const CSS = subscription('s-css', 'f-css', 'CSS-Tricks', 'design');
const FEEDS = [CSS, subscription('s-misc', 'f-misc', 'Misc', null)];

describe('emptyKind', () => {
    test('waits while the subscriptions are loading or failed', () => {
        expect(emptyKind({ kind: 'all' }, null, false)).toBe('waiting');
        expect(emptyKind({ kind: 'category', id: 'empty', slug: 'empty' }, null, false)).toBe('waiting');
    });

    test('All Items with no subscriptions has no feeds', () => {
        expect(emptyKind({ kind: 'all' }, [], false)).toBe('no-feeds');
    });

    test('All Items with subscriptions waits for posts', () => {
        expect(emptyKind({ kind: 'all' }, FEEDS, false)).toBe('waiting');
    });

    test('a category no subscription is in is empty', () => {
        expect(emptyKind({ kind: 'category', id: 'empty', slug: 'empty' }, FEEDS, false)).toBe('empty-category');
    });

    test('a category with a subscription in it waits for posts', () => {
        expect(emptyKind({ kind: 'category', id: 'design', slug: 'design' }, FEEDS, false)).toBe('waiting');
    });

    test('Uncategorized holds the subscriptions with no category; with none left in it, everything is filed', () => {
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, FEEDS, false)).toBe('waiting');
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, [CSS], false)).toBe('all-filed');
    });

    test('Uncategorized with no subscriptions at all has no feeds', () => {
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, [], false)).toBe('no-feeds');
    });

    test('a feed waits for posts', () => {
        expect(emptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, FEEDS, false)).toBe('waiting');
    });

    test('with the Unread filter on, a page with feeds is caught up', () => {
        expect(emptyKind({ kind: 'all' }, FEEDS, true)).toBe('caught-up');
        expect(emptyKind({ kind: 'category', id: 'design', slug: 'design' }, FEEDS, true)).toBe('caught-up');
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, FEEDS, true)).toBe('caught-up');
        expect(emptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, FEEDS, true)).toBe('caught-up');
        expect(emptyKind({ kind: 'all' }, null, true)).toBe('caught-up');
    });

    test('with the Unread filter on, a page with no feeds still says why', () => {
        expect(emptyKind({ kind: 'all' }, [], true)).toBe('no-feeds');
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, [], true)).toBe('no-feeds');
        expect(emptyKind({ kind: 'category', id: 'empty', slug: 'empty' }, FEEDS, true)).toBe('empty-category');
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, [CSS], true)).toBe('all-filed');
    });
});

// A signed-in reader's empty feed keeps waiting (emptyKind above); only a guest's is quiet.
describe('guestEmptyKind', () => {
    test('a guest\'s feed with nothing in 30 days is quiet', () => {
        expect(guestEmptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, false, 0)).toBe('quiet');
    });

    test('a guest\'s other lists wait (an empty catalogue), and every list is caught up with the filter on', () => {
        expect(guestEmptyKind({ kind: 'all' }, false, 0)).toBe('waiting');
        expect(guestEmptyKind({ kind: 'category', id: 'science', slug: 'science' }, false, 0)).toBe('waiting');
        expect(guestEmptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, true, 12)).toBe('caught-up');
        expect(guestEmptyKind({ kind: 'all' }, true, 12)).toBe('caught-up');
    });

    test('a feed with no articles is quiet whatever the Unread filter says', () => {
        expect(guestEmptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, true, 0)).toBe('quiet');
    });

    test('with the count unknown, the filter decides', () => {
        expect(guestEmptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, true, null)).toBe('caught-up');
        expect(guestEmptyKind({ kind: 'feed', id: 'f-css', slug: 'f-css' }, false, null)).toBe('quiet');
    });
});
