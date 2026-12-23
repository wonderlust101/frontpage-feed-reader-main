// slugify: the URL-safe name every category and feed address is built from.

import { describe, expect, test } from 'bun:test';
import { SLUG_MAX_LENGTH, SLUG_PATTERN, slugify } from '../src/slug';

describe('slugify', () => {
    test.each([
        ['Tech News', 'tech-news'],
        ['Bon Appétit', 'bon-appetit'],
        ['C++', 'c'],
        ['  --Hello,  World!--  ', 'hello-world'],
        ['🎮🎮', 'category'],
        ['ニュース', 'category'],
    ])('%p → %p', (text, slug) => {
        expect(slugify(text, 'category')).toBe(slug);
    });

    test('a long name is cut at a dash, at most 60 characters', () => {
        const slug = slugify('The quick brown fox jumps over the lazy dog and keeps on running far away', 'category');

        expect(slug).toBe('the-quick-brown-fox-jumps-over-the-lazy-dog-and-keeps-on');
        expect(slug.length).toBeLessThanOrEqual(60);
    });

    test('a long word with no dash is hard-cut at 60', () => {
        expect(slugify('a'.repeat(90), 'feed')).toBe('a'.repeat(60));
    });

    test('every output matches the pattern and leaves room for a -NNN suffix', () => {
        for (const text of ['Tech News', 'C#', '日本', 'x'.repeat(200), '---', 'Ünïcödé Ñame'])
            expect(`${slugify(text, 'feed')}-999`).toMatch(SLUG_PATTERN);

        expect(60 + '-999'.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    });
});
