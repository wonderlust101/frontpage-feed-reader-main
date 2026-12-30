// createShortId: the 8-character base58 id in every article address.

import { describe, expect, spyOn, test } from 'bun:test';
import { SHORT_ID_PATTERN } from '@frontpage/shared';
import { createShortId } from '../../src/lib/short-id';

describe('createShortId', () => {
    test('gives 8 base58 characters, different each time', () => {
        const ids = Array.from({ length: 1000 }, createShortId);

        for (const id of ids)
            expect(id).toMatch(SHORT_ID_PATTERN);

        expect(new Set(ids).size).toBe(1000);
    });

    // 232 is 4 × 58: the 24 bytes from there up would give the first 24 characters a fifth chance.
    test('gives every character the same number of bytes: those from 232 up are skipped', () => {
        const bytes = Array.from({ length: 256 }, (_, index) => 255 - index);
        const random = spyOn(crypto, 'getRandomValues').mockImplementation(((into: Uint8Array) => {
            into.set(bytes.splice(0, into.length));

            return into;
        }) as typeof crypto.getRandomValues);

        try {
            const characters = Array.from({ length: 232 / 8 }, createShortId).join('');
            const counts = new Map([...characters].map((character) => [character, characters.split(character).length - 1]));

            expect(bytes).toEqual([]);
            expect(counts.size).toBe(58);
            expect(new Set(counts.values())).toEqual(new Set([4]));
        } finally {
            random.mockRestore();
        }
    });
});
