// emptyKind: which empty state a list with no articles shows, from its scope and the reader's subscriptions.

import { UNCATEGORIZED } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { emptyKind } from '../../../../src/app/user/_lib/empty-kind';
import { subscription } from '../../../helpers/reader';

const CSS = subscription('s-css', 'f-css', 'CSS-Tricks', 'design');
const FEEDS = [CSS, subscription('s-misc', 'f-misc', 'Misc', null)];

describe('emptyKind', () => {
    test('waits while the subscriptions are loading or failed', () => {
        expect(emptyKind({ kind: 'all' }, null)).toBe('waiting');
        expect(emptyKind({ kind: 'category', id: 'empty' }, null)).toBe('waiting');
    });

    test('All items with no subscriptions has no feeds', () => {
        expect(emptyKind({ kind: 'all' }, [])).toBe('no-feeds');
    });

    test('All items with subscriptions waits for posts', () => {
        expect(emptyKind({ kind: 'all' }, FEEDS)).toBe('waiting');
    });

    test('a category no subscription is in is empty', () => {
        expect(emptyKind({ kind: 'category', id: 'empty' }, FEEDS)).toBe('empty-category');
    });

    test('a category with a subscription in it waits for posts', () => {
        expect(emptyKind({ kind: 'category', id: 'design' }, FEEDS)).toBe('waiting');
    });

    test('Uncategorized holds the subscriptions with no category; with none left in it, everything is filed', () => {
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED }, FEEDS)).toBe('waiting');
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED }, [CSS])).toBe('all-filed');
    });

    test('Uncategorized with no subscriptions at all has no feeds', () => {
        expect(emptyKind({ kind: 'category', id: UNCATEGORIZED }, [])).toBe('no-feeds');
    });

    test('a feed waits for posts', () => {
        expect(emptyKind({ kind: 'feed', id: 'f-css' }, FEEDS)).toBe('waiting');
    });
});
