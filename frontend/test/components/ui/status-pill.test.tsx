// StatusPill: the one outlined pill for a status that is only seen (Copied, Saved, Not saved).

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { StatusPill } from '../../../src/components/ui/status-pill';

function pill(disc: string) {
    const root = render(
        <StatusPill icon="mark-read" disc={disc}>
            Words
        </StatusPill>,
    ).container.firstElementChild;
    const discEl = root?.querySelector<HTMLElement>('.rounded-full');

    return { root, disc: discEl };
}

describe('StatusPill', () => {
    test('is hidden from assistive tech and the pointer, so its words must also be said beside it', () => {
        const { root } = pill('var(--color-field-tangerine)');

        expect(root?.getAttribute('aria-hidden')).toBe('true');
        expect(root?.className.includes('pointer-events-none')).toBe(true);
        expect(root?.textContent).toBe('Words');
    });

    test('the disc takes the given fill', () => {
        expect(pill('var(--color-field-sky)').disc?.style.background).toBe('var(--color-field-sky)');
    });

    test('renders no disc without an icon: the quiet pill, on a dashed edge', () => {
        const root = render(<StatusPill>Not saved</StatusPill>).container.firstElementChild;

        expect(root?.querySelector('.rounded-full')).toBeNull();
        expect(root?.className).toContain('border-dashed');
        expect(root?.textContent).toBe('Not saved');
    });
});
