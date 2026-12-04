// The README's frontend comment rule, checked: a file opens with at most two lines of comment.

import { Glob } from 'bun';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(import.meta.dir, '../src');

const MAX_HEADER_LINES = 2;

describe('file headers', () => {
    test('are two lines at most', () => {
        const files = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)];
        const long = files.filter((file) => headerLines(readFileSync(join(SRC, file), 'utf8')) > MAX_HEADER_LINES);

        expect(long.sort()).toEqual([]);
    });
});

// The `//` lines a file starts with, after 'use client' and blank lines.
function headerLines(text: string): number {
    const lines = text.split('\n');
    let index = lines[0]?.startsWith("'use client'") ? 1 : 0;
    let count = 0;

    while (lines[index]?.trim() === '')
        index += 1;

    while (lines[index]?.startsWith('//')) {
        count += 1;
        index += 1;
    }

    return count;
}
