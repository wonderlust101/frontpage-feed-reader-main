// The folder, comment and type rules of docs/architecture.md and docs/code-style.md, checked: where hooks and shared components live, what a test mirrors,
// how a file opens, and where text sizes come from.

import { Glob } from 'bun';
import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';

const FRONTEND = join(import.meta.dir, '..');
const SRC = join(FRONTEND, 'src');

const MAX_HEADER_LINES = 2;

const COMPONENT_GROUPS = ['app-shell', 'brand', 'feedback', 'ui'];

const PRIVATE_FOLDERS = ['_assets', '_components', '_data', '_hooks', '_lib'];

// Tests that check all of src/ rather than one file, so they mirror none.
const WHOLE_TREE_CHECKS = ['structure.test.ts', 'app/addresses.test.ts'];

// One job per file: past this, a file is doing several (the largest single job, the row menu, is about 410).
const MAX_FILE_LINES = 450;

const SOURCES = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)].sort();

const TOKENS_CSS = readFileSync(join(SRC, 'styles/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Each role's smallest size in rem at the 100% setting (a phone at 390px and below).
const TEXT_FLOORS: Record<string, number> = { meta: 0.875, small: 0.9375, ui: 0.9375, body: 1, title: 1.125, headline: 1.5, display: 0, specimen: 0 };

// Files that may set a font size by hand, and why.
const HAND_SIZED: Record<string, string> = {
    'app/design-system/': 'the specimens show the type at fixed sizes',
    'app/(marketing)/opengraph-image.tsx': 'the share image is drawn in pixels by next/og',
    'components/brand/logo.tsx': 'the lockup’s text is sized to the mark',
    'features/auth/components/auth-step-frame.tsx': 'the auth brand field sizes its headline in container units, not the reading UI',
};

const HAND_SIZES = [/\btext-\[(?![\d.]+em\])[^\]]*\]/, /\btext-\(length:/, /\[font-size:/, /\btext-(xs|sm|base|lg|[2-9]?xl)\b/, /fontSize\s*:/];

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
        const orphans = tests.filter((file) => !file.startsWith('helpers/') && !WHOLE_TREE_CHECKS.includes(file) && !hasSource(file)).sort();

        expect(orphans).toEqual([]);
    });
});

describe('type', () => {
    test("every text role is fluid and scaled by the reader's setting", () => {
        const unscaled = Object.keys(TEXT_FLOORS).filter((role) => !textClamp(role));

        expect(unscaled).toEqual([]);
    });

    test('phone floors hold at the default text size', () => {
        const low = Object.entries(TEXT_FLOORS).filter(([role, floor]) => {
            const [minPart = '', , maxPart = ''] = (textClamp(role) ?? '').split(',');
            const min = Number(minPart.trim().match(/^([\d.]+)rem/)?.[1] ?? NaN);
            const max = parseFloat(maxPart);

            return !(min >= floor && max >= min);
        });

        expect(low.map(([role]) => role)).toEqual([]);
    });

    test("the reader's scale is set on :root only", () => {
        const rules = [...TOKENS_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: (match[1] ?? '').trim(), body: match[2] ?? '' }));
        const scaleRules = rules.filter((rule) => /--text-scale\s*:/.test(rule.body));
        const sizeRule = (step: string) => rules.find((rule) => rule.selector === `:root[data-text-size='${step}']`)?.body ?? '';

        expect(rules.find((rule) => rule.selector === ':root')?.body).toMatch(/--text-scale:\s*1;/);
        expect(scaleRules.filter((rule) => !rule.selector.startsWith(':root') || rule.selector.includes('[data-theme-scope'))).toEqual([]);
        expect(['90', '125', '150', '200'].map((step) => sizeRule(step).match(/--text-scale:\s*([\d.]+)/)?.[1])).toEqual(['0.9', '1.25', '1.5', '2']);
        expect(rules.filter((rule) => rule.selector.includes('data-text-size') && rule.body.includes('--text-body'))).toEqual([]);
    });

    test('fields never drop below 16px', () => {
        const small = SOURCES.filter((file) => file.endsWith('.tsx')).flatMap((file) => {
            const text = readFileSync(join(SRC, file), 'utf8');

            return [...text.matchAll(/<(input|select|textarea)\b/g)]
                .map((match) => ({ tag: tagAt(text, match.index), line: text.slice(0, match.index).split('\n').length }))
                .filter(({ tag }) => !/type="(checkbox|radio|range|hidden|file|color)"/.test(tag))
                .filter(({ tag }) => /\btext-(\[|(meta|small|ui|body|title|headline|display|specimen|field|xs|sm|base|lg|\d?xl)(?![\w-]))/.test(tag))
                .filter(({ tag }) => /\btext-body(?![\w-])/.test(tag) || !/\btext-field(?![\w-])|\bpalette-input\b/.test(tag))
                .map(({ line }) => `${file}:${line}`);
        });

        expect(small).toEqual([]);
        expect(TOKENS_CSS).toContain('--text-field: max(1rem, var(--text-ui))');
        expect(readFileSync(join(SRC, 'app/globals.css'), 'utf8')).toMatch(/\.palette-input \{[^}]*font-size: max\(1rem, var\(--text-body\)\);/);
    });

    test('no component sets a font size by hand', () => {
        const checked = SOURCES.filter((file) => !Object.keys(HAND_SIZED).some((exempt) => file.startsWith(exempt)));
        const handSized = checked.filter((file) => HAND_SIZES.some((pattern) => pattern.test(readFileSync(join(SRC, file), 'utf8'))));

        expect(handSized).toEqual([]);
    });
});

describe('motion', () => {
    test('only reduced-motion.ts reads prefers-reduced-motion in JS', () => {
        const readers = SOURCES.filter((file) => readFileSync(join(SRC, file), 'utf8').includes('prefers-reduced-motion'));

        expect(readers).toEqual(['lib/preferences/reduced-motion.ts']);
    });
});

describe('speed', () => {
    // Tailwind writes them as "anything in a group that has …", so after each small change the browser checks every element
    // on the page again: 50ms beside a long list on a slow phone. globals.css has the variants to use instead.
    test('no class is a group-has or a peer-has', () => {
        const slow = SOURCES.filter((file) => /\b(group|peer)-has-/.test(readFileSync(join(SRC, file), 'utf8')));

        expect(slow).toEqual([]);
    });
});

// The clamp(…) inside a text role's `calc(clamp(…) * var(--text-scale))`, or undefined if it isn't written that way.
function textClamp(role: string): string | undefined {
    return TOKENS_CSS.match(new RegExp(`--text-${role}:\\s*calc\\(clamp\\((.+)\\) \\* var\\(--text-scale\\)\\);`))?.[1];
}

// A JSX opening tag from its `<` to its own `>`, skipping any `>` inside {expressions} or "strings".
function tagAt(text: string, start: number): string {
    let depth = 0;
    let quoted = false;

    for (let index = start; index < text.length; index += 1) {
        const char = text[index];

        if (char === '"' && depth === 0)
            quoted = !quoted;
        else if (!quoted && char === '{')
            depth += 1;
        else if (!quoted && char === '}')
            depth -= 1;
        else if (!quoted && depth === 0 && char === '>')
            return text.slice(start, index + 1);
    }

    return text.slice(start);
}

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

    return ['.ts', '.tsx', '.css'].some((ext) => existsSync(join(SRC, path + ext)) || existsSync(join(FRONTEND, path + ext)));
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
