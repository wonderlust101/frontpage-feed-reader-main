// itemListPath: an article list's API path, from its scope and cursor.

import { describe, expect, test } from 'bun:test';
import { itemListPath, itemPath } from '../../../src/features/items/item-list-path';

describe('itemListPath', () => {
    test('encodes the scope and the cursor', () => {
        expect(itemListPath({ kind: 'all' }, null)).toBe('/api/items');
        expect(itemListPath({ kind: 'category', id: 'a/b' }, null)).toBe('/api/items?category=a%2Fb');
        expect(itemListPath({ kind: 'all' }, 'xyz')).toBe('/api/items?cursor=xyz');
        expect(itemListPath({ kind: 'feed', id: 'f1' }, 'c 1')).toBe('/api/items?feed=f1&cursor=c%201');
    });

    test('asks for unread articles only when filtered', () => {
        expect(itemListPath({ kind: 'all' }, null, true)).toBe('/api/items?unread=true');
        expect(itemListPath({ kind: 'feed', id: 'f1' }, 'c1', true)).toBe('/api/items?feed=f1&unread=true&cursor=c1');
    });

    test('asks for a size, and for what arrived since a time', () => {
        expect(itemListPath({ kind: 'all' }, 'c1', false, 100, '2026-12-27T14:00:00.000Z')).toBe('/api/items?cursor=c1&limit=100&since=2026-12-27T14%3A00%3A00.000Z');
    });
});

describe('itemPath', () => {
    test('encodes the id and the scope', () => {
        expect(itemPath({ kind: 'all' }, 'i 1')).toBe('/api/items/i%201');
        expect(itemPath({ kind: 'category', id: 'a/b' }, 'i1')).toBe('/api/items/i1?category=a%2Fb');
        expect(itemPath({ kind: 'feed', id: 'f1' }, 'i1')).toBe('/api/items/i1?feed=f1');
    });
});
