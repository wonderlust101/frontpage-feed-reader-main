// The landing's styles sit beside its page: no other route downloads them, and none depends on them.

import { Glob } from 'bun';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(import.meta.dir, '../../../src');
const LANDING_CLASS = /\blanding-[a-z]/;

const read = (file: string) => readFileSync(join(SRC, file), 'utf8');

describe('landing.css', () => {
    test('holds every landing rule, so the shared sheets have none', () => {
        const shared = ['styles/components.css', 'styles/tokens.css', 'app/globals.css'];

        expect(shared.filter((file) => /\.landing-/.test(read(file)))).toEqual([]);
        expect(read('app/(marketing)/landing.css')).toMatch(/\.landing-page/);
    });

    test('is used by the landing page alone', () => {
        const users = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)].filter((file) => LANDING_CLASS.test(read(file)));

        expect(users.filter((file) => !file.startsWith('app/(marketing)/'))).toEqual([]);
    });
});
