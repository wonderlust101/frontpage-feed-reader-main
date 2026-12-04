// The README's folder rules and comment rule, checked: where hooks and shared components live, what a test mirrors,
// and how a file opens.

import { Glob } from 'bun';
import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';

const FRONTEND = join(import.meta.dir, '..');
const SRC = join(FRONTEND, 'src');

const MAX_HEADER_LINES = 2;

const COMPONENT_GROUPS = ['app-shell', 'brand', 'feedback', 'ui'];

const PRIVATE_FOLDERS = ['_assets', '_components', '_data', '_hooks', '_lib'];

// One job per file: past this, a file is doing several (the largest single job, the row menu, is about 410).
const MAX_FILE_LINES = 450;

const SOURCES = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)].sort();

describe('file headers', () => {
    test('are two lines at most', () => {
        const long = SOURCES.filter((file) => headerLines(readFileSync(join(SRC, file), 'utf8')) > MAX_HEADER_LINES);

        expect(long).toEqual([]);
    });
});

describe('folders', () => {
    test('every hook file is in a hooks/ or _hooks/ folder, and those folders hold only hook files', () => {
        const misplaced = SOURCES.filter((file) => basename(file).startsWith('use-') !== isHooksFolder(basename(dirname(file))));

        expect(misplaced).toEqual([]);
    });

    test('shared components sit in one of their groups, never loose', () => {
        const entries = readdirSync(join(SRC, 'components'), { withFileTypes: true });
        const strays = entries.filter((entry) => !entry.isDirectory() || !COMPONENT_GROUPS.includes(entry.name)).map((entry) => entry.name);

        expect(strays.sort()).toEqual([]);
    });

    test('a route keeps its own code in _components, _hooks, _lib, _data or _assets', () => {
        const folders = new Set(SOURCES.flatMap((file) => file.split('/').slice(0, -1)));
        const unknown = [...folders].filter((folder) => folder.startsWith('_') && !PRIVATE_FOLDERS.includes(folder));

        expect(unknown.sort()).toEqual([]);
    });

    test("a route's private folders are imported only from inside that route", () => {
        const leaks = SOURCES.flatMap((file) =>
            importsOf(file)
                .filter((target) => target.includes('/_') && target.startsWith('app/'))
                .filter((target) => !file.startsWith(target.slice(0, target.indexOf('/_') + 1)))
                .map((target) => `${file} → ${target}`));

        expect(leaks).toEqual([]);
    });

    test(`no file is over ${MAX_FILE_LINES} lines`, () => {
        const long = SOURCES.filter((file) => readFileSync(join(SRC, file), 'utf8').split('\n').length > MAX_FILE_LINES);

        expect(long).toEqual([]);
    });

    test('every test file mirrors a source file', () => {
        const tests = [...new Glob('**/*.test.{ts,tsx}').scanSync(join(FRONTEND, 'test'))];
        const orphans = tests.filter((file) => !file.startsWith('helpers/') && file !== 'structure.test.ts' && !hasSource(file)).sort();

        expect(orphans).toEqual([]);
    });
});

// The src/ paths a file imports, from @/ and relative specifiers.
function importsOf(file: string): string[] {
    const specifiers = [...readFileSync(join(SRC, file), 'utf8').matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');

    return specifiers.flatMap((specifier) => {
        if (specifier.startsWith('@/'))
            return [specifier.slice(2)];

        return specifier.startsWith('.') ? [normalize(join(dirname(file), specifier))] : [];
    });
}

function isHooksFolder(folder: string): boolean {
    return folder === 'hooks' || folder === '_hooks';
}

// test/a/b.test.tsx tests src/a/b.ts(x), or a frontend root file such as next.config.ts.
function hasSource(testFile: string): boolean {
    const path = testFile.replace(/\.test\.tsx?$/, '');

    return ['.ts', '.tsx'].some((ext) => existsSync(join(SRC, path + ext)) || existsSync(join(FRONTEND, path + ext)));
}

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
