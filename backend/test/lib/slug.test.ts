// pickFreeSlug: a reader's slugs never repeat.

import { describe, expect, test } from 'bun:test';
import { pickFreeSlug } from '../../src/lib/slug';

describe('pickFreeSlug', () => {
    test.each([
        ['free', 'tech', [], 'tech'],
        ['taken', 'tech', ['tech'], 'tech-2'],
        ['-2 taken too', 'tech', ['tech', 'tech-2'], 'tech-3'],
        ['UUID-shaped counts as taken', '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b', [], '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b-2'],
    ])('%s', (_case, base, taken, slug) => {
        expect(pickFreeSlug(base, new Set(taken))).toBe(slug);
    });
});
