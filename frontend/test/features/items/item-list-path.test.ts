// itemListPath: an article list's API path, from its scope and cursor.

import { describe, expect, test } from 'bun:test';
import { itemListPath } from '../../../src/features/items/item-list-path';

describe('itemListPath', () => {
    test('encodes the scope and the cursor', () => {
        expect(itemListPath({ kind: 'all' }, null)).toBe('/api/items');
        expect(itemListPath({ kind: 'category', id: 'a/b' }, null)).toBe('/api/items?category=a%2Fb');
        expect(itemListPath({ kind: 'all' }, 'xyz')).toBe('/api/items?cursor=xyz');
        expect(itemListPath({ kind: 'feed', id: 'f1' }, 'c 1')).toBe('/api/items?feed=f1&cursor=c%201');
    });
});
