// PageRule: the plain rule, and the broken and quiet rules that end in a pill.

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { PageRule } from '../../../src/components/ui/page-rule';

describe('PageRule', () => {
    test('with no status it has no dashed part and no pill', () => {
        const { container } = render(<PageRule color="sky" />);

        expect(container.querySelector('.border-dashed, .border-dotted')).toBeNull();
        expect(container.textContent).toBe('');
    });

    test('broken shows red dashes and the pill, and the whole rule is hidden from readers', () => {
        const { container } = render(<PageRule color="sky" status={{ tone: 'broken', pill: "Can't reach" }} />);

        expect(container.textContent).toBe("Can't reach");
        expect(container.querySelector('.border-dashed')).toBeTruthy();
        expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    });

    test('quiet shows dots and the pill', () => {
        const { container } = render(<PageRule color="sky" status={{ tone: 'quiet', pill: 'Quiet lately' }} />);

        expect(container.textContent).toBe('Quiet lately');
        expect(container.querySelector('.border-dotted')).toBeTruthy();
        expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    });

    // The shared status pill (StatusPill): its words, and the status mark on a paper disc in its own red or amber.
    test.each([
        ['broken', "Can't reach", 'lucide-soft-diamond', 'text-error'],
        ['quiet', 'Quiet lately', 'lucide-clock', 'text-warning'],
    ] as const)('the %s rule ends in the status pill', (tone, pill, icon, mark) => {
        const { container } = render(<PageRule color="sky" status={{ tone, pill }} />);
        const disc = container.querySelector<HTMLElement>('[data-theme-scope="light"]');
        const statusPill = disc?.parentElement;

        expect(statusPill?.textContent).toBe(pill);
        expect(statusPill?.classList.contains('-rotate-2')).toBe(true);
        expect(statusPill?.classList.contains('max-w-[calc(100%-3.5rem)]')).toBe(true);
        expect(disc?.style.background).toBe('var(--color-paper)');
        expect(disc?.classList.contains(mark)).toBe(true);
        expect(disc?.querySelector(`svg.${icon}`)).toBeTruthy();
    });

    // The rule stays mostly the page's colour, and only its tail breaks before the pill; on a phone the solid part gives way.
    test.each([
        ['broken', 'basis-[60%]'],
        ['quiet', 'basis-[80%]'],
    ] as const)('the %s rule keeps the page colour for most of its width', (tone, basis) => {
        const { container } = render(<PageRule color="sky" status={{ tone, pill: 'Pill' }} />);
        const solid = container.firstElementChild?.firstElementChild;

        expect(solid?.classList.contains(basis)).toBe(true);
        expect(solid?.classList.contains('min-w-0')).toBe(true);
    });

    test('No color draws a 1.5px ink rule in the same 3px box, so a byline keeps its height', () => {
        const { container } = render(<PageRule color="var(--color-field-none)" />);
        const rule = container.firstElementChild as HTMLElement;

        expect(rule.className).toContain('h-[3px]');
        expect(rule.className).toContain('border-t-[1.5px]');
        expect(rule.className).toContain('border-rule');
        expect(rule.style.background).toBe('');
    });

    test('with a status, No color draws the same ink rule in the solid part', () => {
        const { container } = render(<PageRule color="var(--color-field-none)" status={{ tone: 'broken', pill: "Can't reach" }} />);
        const solid = container.firstElementChild!.firstElementChild as HTMLElement;

        expect(solid.className).toContain('border-t-[1.5px]');
        expect(solid.style.background).toBe('');
    });

    test('any other colour keeps its fill', () => {
        const { container } = render(<PageRule color="var(--color-field-coral)" />);

        expect((container.firstElementChild as HTMLElement).style.background).toBe('var(--color-field-coral)');
    });
});
