// createShortId: the 8-character base58 id in every article address.

import { describe, expect, test } from 'bun:test';
import { SHORT_ID_PATTERN } from '@frontpage/shared';
import { createShortId } from '../../src/lib/short-id';

describe('createShortId', () => {
    test('gives 8 base58 characters, different each time', () => {
        const ids = Array.from({ length: 1000 }, createShortId);

        for (const id of ids)
            expect(id).toMatch(SHORT_ID_PATTERN);

        expect(new Set(ids).size).toBe(1000);
    });

    test('uses every character about equally (no modulo bias)', () => {
        const counts = new Map<string, number>();

        for (let i = 0; i < 7250; i++)
            for (const char of createShortId())
                counts.set(char, (counts.get(char) ?? 0) + 1);

        const seen = [...counts.values()];

        expect(counts.size).toBe(58);
        expect(Math.max(...seen) / Math.min(...seen)).toBeLessThan(1.5);
    });
});
