// toggleInSet: adds a missing value, removes a present one, and never changes the set it was given.

import { describe, expect, test } from 'bun:test';
import { toggleInSet } from '../../src/lib/toggle-in-set';

describe('toggleInSet', () => {
    test('adds a missing value and removes a present one, leaving the input as it was', () => {
        const start = new Set(['a']);

        expect([...toggleInSet(start, 'b')]).toEqual(['a', 'b']);
        expect([...toggleInSet(start, 'a')]).toEqual([]);
        expect([...start]).toEqual(['a']);
    });
});
