// The Motion setting's CSS mirror: every reduced-motion rule has a data-motion twin in the same layer with the same
// body, and every full-motion rule steps aside for the setting, so Reduced does exactly what the OS setting does. And speed.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Block {
    prelude: string;
    body: string;
    // The at-rules and selectors around the block, outermost first.
    path: string[];
    children: Block[];
}

const REDUCED = ":where(:root[data-motion='reduce'])";
const FULL = ":where(:root:not([data-motion='reduce']))";

const WELCOME_SHEETS = ['welcome', 'mood-tiles', 'small-front-page', 'how-it-works', 'mood-strip', 'tear-sheet', 'feed-pick'].map((name) => `features/welcome/components/${name}.css`);

const SHEETS = ['styles/components.css', 'app/globals.css', 'app/(marketing)/landing.css', 'app/(app)/discover/discover.css', ...WELCOME_SHEETS].map((file) => ({
    file,
    blocks: flatten(parseBlocks(readFileSync(join(import.meta.dir, '../../src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), [])),
}));

// The blocks of `css` at one nesting level, each with its own parsed children.
function parseBlocks(css: string, path: string[]): Block[] {
    const blocks: Block[] = [];
    let depth = 0;
    let preludeStart = 0;
    let bodyStart = 0;
    let prelude = '';

    for (let index = 0; index < css.length; index += 1) {
        const char = css[index];

        if (char === '{') {
            if (depth === 0) {
                prelude = squash(css.slice(preludeStart, index));
                bodyStart = index + 1;
            }

            depth += 1;
        } else if (char === '}') {
            depth -= 1;

            if (depth === 0) {
                const body = css.slice(bodyStart, index);

                blocks.push({ prelude, body, path, children: parseBlocks(body, [...path, prelude]) });
                preludeStart = index + 1;
            }
        } else if (char === ';' && depth === 0) {
            preludeStart = index + 1;
        }
    }

    return blocks;
}

// The prefers-reduced-motion media blocks, leaving out the @custom-variant bodies, which are the variants' own definition.
function motionBlocks(blocks: Block[], value: 'reduce' | 'no-preference'): Block[] {
    return blocks.filter((block) => block.prelude.includes(`prefers-reduced-motion: ${value}`) && !block.path.some((outer) => outer.startsWith('@custom-variant')));
}

function flatten(blocks: Block[]): Block[] {
    return blocks.flatMap((block) => [block, ...flatten(block.children)]);
}

function squash(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}

// A selector list split on its top-level commas, so `:is(a, b)` stays whole.
function selectorsOf(prelude: string): string[] {
    const selectors: string[] = [];
    let depth = 0;
    let current = '';

    for (const char of prelude) {
        if (char === ',' && depth === 0) {
            selectors.push(current.trim());
            current = '';
            continue;
        }

        if (char === '(' || char === '[')
            depth += 1;
        else if (char === ')' || char === ']')
            depth -= 1;

        current += char;
    }

    return [...selectors, current.trim()];
}

// The twin sits beside the media block (same layer, same @supports) and keys each selector on data-motion instead.
function isTwin(candidate: Block, rule: Block, mediaPath: string[]): boolean {
    const expected = selectorsOf(rule.prelude).map((selector) => `${REDUCED} ${selector}`);

    return (
        candidate.path.join('|') === mediaPath.join('|') &&
        selectorsOf(candidate.prelude).join(',') === expected.join(',') &&
        squash(candidate.body) === squash(rule.body)
    );
}

describe('speed', () => {
    // Behind a :has(), `*` has the browser check every element of the page again after each small change: 40ms on Discover on
    // a slow phone, for every script that streams in. In forced colors it stays: a choice's words all take one color.
    test('no rule asks :has() and then styles *', () => {
        const slow = SHEETS.flatMap(({ blocks }) => blocks).filter(({ prelude, path }) =>
            [...path, prelude].some((part) => part.includes(':has(')) &&
            selectorsOf(prelude).some((selector) => /(^|[\s>+~])\*$/.test(selector)) &&
            !path.some((outer) => outer.includes('forced-colors')));

        expect(slow.map(({ prelude, path }) => [...path, prelude].join(' › '))).toEqual([]);
    });
});

describe('touch', () => {
    // A phone keeps :hover on what was tapped last, so the look would stay after the finger has gone.
    test('a mouse-over look is only for what can hover', () => {
        const PAUSES_A_MESSAGE = '.toast-timer';
        const stuck = SHEETS.flatMap(({ file, blocks }) =>
            blocks
                .filter(({ prelude, path }) => prelude.includes(':hover') && !prelude.includes(PAUSES_A_MESSAGE) && !path.some((outer) => outer.includes('hover: hover')))
                // With less motion these only stop a move.
                .filter(({ prelude, path }) => ![...path, prelude].some((part) => part.includes("data-motion='reduce'") || part.includes('prefers-reduced-motion: reduce')))
                .map(({ prelude }) => `${file}: ${prelude}`));

        expect(stuck).toEqual([]);
    });
});

describe('corners', () => {
    // A circle, a pill and what is drawn at another size (the landing's pictures) have their own.
    test('a corner is one of the steps in tokens.css', () => {
        const odd = SHEETS.filter(({ file }) => !file.includes('landing.css')).flatMap(({ file, blocks }) =>
            blocks
                .filter(({ children }) => children.length === 0)
                .flatMap(({ prelude, body }) => [...body.matchAll(/border-radius:\s*(\d+)px;/g)].filter(([, px]) => Number(px) > 4 && Number(px) < 999).map(([rule]) => `${file}: ${prelude} ${rule}`)));

        expect(odd).toEqual([]);
    });
});

describe('reduced motion', () => {
    test('every prefers-reduced-motion: reduce rule has a data-motion twin with the same body', () => {
        const rules = SHEETS.flatMap(({ file, blocks }) =>
            motionBlocks(blocks, 'reduce').flatMap((media) => media.children.map((rule) => ({ file, rule, isTwinned: blocks.some((twin) => isTwin(twin, rule, media.path)) }))),
        );

        // Twelve today: a parse that found none would pass with nothing checked.
        expect(rules.length).toBeGreaterThanOrEqual(12);
        expect(rules.filter((found) => !found.isTwinned).map(({ file, rule }) => `${file}: ${rule.prelude}`)).toEqual([]);
    });

    test('every no-preference rule is gated on data-motion', () => {
        const ungated = SHEETS.flatMap(({ file, blocks }) =>
            motionBlocks(blocks, 'no-preference')
                .flatMap((media) => media.children)
                .filter((rule) => !selectorsOf(rule.prelude).every((selector) => selector.startsWith(`${FULL} `)))
                .map((rule) => `${file}: ${rule.prelude}`),
        );

        expect(ungated).toEqual([]);
    });

    test("Tailwind's motion-reduce and motion-safe variants follow the setting", () => {
        const variants = SHEETS.find((sheet) => sheet.file === 'app/globals.css')!.blocks.filter((block) => block.prelude.startsWith('@custom-variant motion-'));
        const bodies = Object.fromEntries(variants.map((variant) => [variant.prelude, squash(variant.body)]));

        expect(bodies['@custom-variant motion-reduce']).toContain("&:where([data-motion='reduce'] *) { @slot; }");
        expect(bodies['@custom-variant motion-safe']).toContain("&:where(:root:not([data-motion='reduce']) *) { @slot; }");
    });
});
