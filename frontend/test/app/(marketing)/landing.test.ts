// The landing's styles sit beside its page: only it and the privacy page, which has its bar and footer, download them.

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

    // The shared rule that hides a ring from script-only focus (tabindex -1) has the same weight and loads first, so the
    // band's ring has to leave those elements out itself. The sample's row is one, and a click focuses it.
    test('draws the band’s focus ring only on what Tab can reach', () => {
        const rings = [...read('app/(marketing)/landing.css').matchAll(/^(\.landing-[^{]*:focus-visible[^{]*)\{/gm)].map((match) => match[1]!.trim());

        expect(rings.length).toBeGreaterThan(0);
        expect(rings.filter((selector) => !selector.includes(":not([tabindex='-1'])"))).toEqual([]);
    });

    test('is used by the public pages alone', () => {
        const users = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)].filter((file) => LANDING_CLASS.test(read(file)));

        expect(users.filter((file) => !file.startsWith('app/(marketing)/'))).toEqual([]);
    });
});
