// QuietPattern: the article's shapes as SVG, at the mock's strengths in a colour or as faint ink lines with none.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { QuietPattern } from '../../../../src/features/items/components/quiet-pattern';

withDom();

// Seed 'a' at 300 × 200 draws 4 circles, 2 rings and a lozenge (quiet-pattern.test.ts pins them).
function renderPattern(isInk: boolean) {
    const svg = render(<QuietPattern seed="a" height={200} isInk={isInk} />).container.querySelector('svg')!;

    return { svg, fills: [...svg.querySelectorAll('[data-fill]')], rings: [...svg.querySelectorAll('circle[fill="none"]')] };
}

describe('QuietPattern', () => {
    test('ink lines: fills at 0.09, rings a 3-wide stroke at 0.55', () => {
        const { svg, fills, rings } = renderPattern(true);

        expect(svg.dataset.pattern).toBe('ink');
        expect(fills.map((fill) => fill.getAttribute('opacity'))).toEqual(['0.09', '0.09', '0.09', '0.09', '0.09']);
        expect(rings.map((ring) => [ring.getAttribute('stroke-width'), ring.getAttribute('opacity')])).toEqual([['3', '0.55'], ['3', '0.55']]);
    });

    test('a colour keeps the mock\'s strengths: rings a 4-wide stroke at 0.7', () => {
        const { svg, rings } = renderPattern(false);

        expect(svg.dataset.pattern).toBe('field');
        expect(rings.map((ring) => [ring.getAttribute('stroke-width'), ring.getAttribute('opacity')])).toEqual([['4', '0.7'], ['4', '0.7']]);
    });

    // The dark rule halves `[data-fill]` only (H5): a ring marked as a fill would shrink to a speck.
    test('only filled shapes are marked as fills, never rings', () => {
        const { fills, rings } = renderPattern(false);

        expect(fills.map((fill) => fill.tagName.toLowerCase()).sort()).toEqual(['circle', 'circle', 'circle', 'circle', 'rect']);
        expect(fills.every((fill) => fill.getAttribute('fill') === 'currentColor')).toBe(true);
        expect(rings).toHaveLength(2);
        expect(rings.some((ring) => ring.hasAttribute('data-fill'))).toBe(false);
    });
});
