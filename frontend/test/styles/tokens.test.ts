// WCAG contrast of the token pairs the design leans on, read from tokens.css so a changed hex can't slip under 4.5:1.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Only the base block: the high-contrast blocks further down re-declare some tokens.
const SHEET = readFileSync(join(import.meta.dir, '../../src/styles/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const BASE = SHEET.split('@media')[0] ?? '';

function token(name: string): { light: string; dark: string } {
    const value = new RegExp(`--color-${name}:\\s*([^;]+);`).exec(BASE)?.[1]?.trim() ?? '';
    const [light, dark] = value.match(/#[0-9a-f]{6}/gi) ?? [];

    if (!light || !/^(light-dark\(#\w{6},\s*#\w{6}\)|#\w{6})$/.test(value)) {
        throw new Error(`--color-${name} is not a plain hex or light-dark() hex pair: ${value}`);
    }

    return { light, dark: dark ?? light };
}

function luminance(hex: string): number {
    const channel = (i: number) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;

        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };

    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
    const [x, y] = [luminance(a), luminance(b)];

    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// [text, surface, minimum]; each pair is checked in both themes.
const PAIRS: [string, string, number][] = [
    ['on-field', 'field-lemon', 4.5],
    ['on-ink', 'destructive', 4.5],
    ['ink', 'ground', 7],
    ['ink-2', 'workspace', 4.5],
    ['meta', 'ground', 4.5],
    ['meta', 'workspace', 4.5],
    ['meta', 'ground-2', 4.5],
    ['error', 'ground', 4.5],
    ['error', 'workspace', 4.5],
    ['error', 'ground-2', 4.5],
    // The toast and the selection bar are ink: their red is the other theme's.
    ['error-inverse', 'ink', 4.5],
    ['warning', 'workspace', 4.5],
    ['success', 'workspace', 4.5],
];

// High contrast promises 7:1. Its two blocks are the setting's and the system's.
describe('high contrast', () => {
    const blocks = [...SHEET.matchAll(/\{([^{}]*--color-warning:\s*light-dark\(#6b4000[^{}]*)\}/g)].map(([, block]) => block ?? '');

    test.each(['destructive', 'success-fill'])('on-ink on %s reaches 7:1, set by the reader or by the system', (fill) => {
        const fills = blocks.map((block) => new RegExp(`--color-${fill}:\\s*(#[0-9a-f]{6});`).exec(block)?.[1] ?? '');

        expect(fills).toHaveLength(2);

        for (const hex of fills)
            expect(contrast(token('on-ink').light, hex)).toBeGreaterThanOrEqual(7);
    });
});

describe('token contrast', () => {
    for (const [text, surface, minimum] of PAIRS) {
        for (const theme of ['light', 'dark'] as const) {
            test(`${text} on ${surface} (${theme}) reaches ${minimum}:1`, () => {
                expect(contrast(token(text)[theme], token(surface)[theme])).toBeGreaterThanOrEqual(minimum);
            });
        }
    }

    // A control's edge is a boundary, not text: 3:1 against what it sits on.
    test('the dark control edge reaches 3:1 on the dark ground', () => {
        // Ink in light, a hex of its own in dark.
        const edge = /--color-control-edge:\s*light-dark\([^#;]*(#[0-9a-f]{6})\)/i.exec(BASE)?.[1] ?? '';

        expect(contrast(edge, token('ground').dark)).toBeGreaterThanOrEqual(3);
    });
});

// The landing shows high contrast in one box. It has to be the app's own, so the box and the setting share one rule.
describe('data-contrast-scope', () => {
    test('uses the same values as the Contrast setting', () => {
        const sheet = readFileSync(join(import.meta.dir, '../../src/styles/tokens.css'), 'utf8');

        expect(sheet).toMatch(/:root\[data-contrast='more'\],\s*\[data-contrast-scope='more'\] \{/);
    });
});
