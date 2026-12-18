// StatusPill: the one outlined pill for a status that is only seen (All caught up, Copied, Missing, a feed's broken or quiet label).

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { StatusPill } from '../../../src/components/ui/status-pill';

function pill(icon: 'error' | 'quiet' | 'caught-up', disc: string) {
    const root = render(
        <StatusPill icon={icon} disc={disc}>
            Words
        </StatusPill>,
    ).container.firstElementChild;
    const discEl = root?.querySelector<HTMLElement>('[data-theme-scope="light"]');

    return { root, disc: discEl };
}

describe('StatusPill', () => {
    test('is hidden from assistive tech and the pointer, so its words must also be said beside it', () => {
        const { root } = pill('caught-up', 'var(--color-field-tangerine)');

        expect(root?.getAttribute('aria-hidden')).toBe('true');
        expect(root?.className.includes('pointer-events-none')).toBe(true);
        expect(root?.textContent).toBe('Words');
    });

    test('the disc takes the given fill, in the light theme', () => {
        expect(pill('caught-up', 'var(--color-field-sky)').disc?.style.background).toBe('var(--color-field-sky)');
    });

    test.each([
        ['error', 'text-error'],
        ['quiet', 'text-warning'],
        ['caught-up', 'text-on-field'],
    ] as const)('a %s mark is %s', (icon, tone) => {
        expect(pill(icon, 'var(--color-paper)').disc?.className.includes(tone)).toBe(true);
    });

    test('renders no disc without an icon: the quiet pill, on a dashed edge', () => {
        const root = render(<StatusPill>Not saved</StatusPill>).container.firstElementChild;

        expect(root?.querySelector('[data-theme-scope="light"]')).toBeNull();
        expect(root?.className).toContain('border-dashed');
        expect(root?.textContent).toBe('Not saved');
    });
});
