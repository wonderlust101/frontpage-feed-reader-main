// No address in the app's code starts /user or /guest any more: readers and guests share one route tree (/feed, /c/…).

import { Glob } from 'bun';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(import.meta.dir, '../../src');

// A string literal in any quote that opens with either old prefix ('/users' counts too: no such address exists).
const OLD_ADDRESS = /['"`]\/(user|guest)/;

describe('addresses', () => {
    test('no string literal starts with /user or /guest', () => {
        const found = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)]
            .flatMap((file) => readFileSync(join(SRC, file), 'utf8').split('\n').map((line, index) => ({ at: `${file}:${index + 1}`, line })))
            .filter(({ line }) => OLD_ADDRESS.test(line))
            .map(({ at }) => at);

        expect(found).toEqual([]);
    });
});
