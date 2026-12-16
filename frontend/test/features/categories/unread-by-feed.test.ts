// unreadByFeed: each followed feed's unread count, read from the categories' list the cache already holds.

import { describe, expect, test } from 'bun:test';
import { unreadByFeed } from '../../../src/features/categories/unread-by-feed';
import { CATEGORY_LIST } from '../../helpers/reader';

describe('unreadByFeed', () => {
    test('no list yet: no counts', () => {
        expect(unreadByFeed(undefined).size).toBe(0);
    });

    test('maps each feed to its unread count', () => {
        const counts = unreadByFeed({ ...CATEGORY_LIST, feeds: [{ feedId: 'f1', unread: 3 }, { feedId: 'f2', unread: 0 }] });

        expect([counts.get('f1'), counts.get('f2'), counts.get('nope')]).toEqual([3, 0, undefined]);
    });
});
