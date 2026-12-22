import { describe, expect, test } from 'bun:test';
import { itemKey, itemsKey } from '../../../src/lib/query/keys';

describe('query keys', () => {
    test('a scope is keyed by its id, never its slug, so a rename keeps the cache', () => {
        const before = { kind: 'category', id: 'c1', slug: 'tech' } as const;
        const after = { ...before, slug: 'design' };

        expect(itemsKey(after)).toEqual(itemsKey(before));
        expect(itemsKey(after, true)).toEqual(itemsKey(before, true));
        expect(itemKey(after, 'x7Kp2mQa')).toEqual(itemKey(before, 'x7Kp2mQa'));
    });
});
