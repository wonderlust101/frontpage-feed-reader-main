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

    // Ink and paper nearly meet in dark mode; the sticker colours stay the same in both themes, like a feed sticker.
    test.each([
        ['broken', "Can't reach", ['bg-on-field', 'text-paper']],
        ['quiet', 'Quiet lately', ['bg-paper', 'text-on-field']],
    ] as const)('the %s pill uses the fixed sticker colours', (tone, pill, colours) => {
        const { container } = render(<PageRule color="sky" status={{ tone, pill }} />);
        const sticker = container.querySelector('[data-theme-scope="light"]');
        const classes = sticker?.classList;

        expect(sticker?.textContent).toBe(pill);

        expect(classes?.contains('border-on-field')).toBe(true);
        expect(colours.every((name) => classes?.contains(name))).toBe(true);
        expect([...(classes ?? [])].filter((name) => /^(bg|text|border)-ink$/.test(name))).toEqual([]);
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

    // In dark mode the ink pill would melt into the dark page; a paper ring outside its light scope keeps its edge.
    test('the pill sits tilted in a ring that is transparent in light mode and paper in dark mode', () => {
        const { container } = render(<PageRule color="sky" status={{ tone: 'broken', pill: "Can't reach" }} />);
        const sticker = container.querySelector('[data-theme-scope="light"]');
        const wrapper = sticker?.parentElement;

        expect(wrapper?.className.split(' ')).toEqual(expect.arrayContaining(['-rotate-2', 'ring-2', 'ring-[light-dark(transparent,var(--color-paper))]', 'max-w-[calc(100%-3.5rem)]']));
        expect(wrapper?.hasAttribute('data-theme-scope')).toBe(false);
        expect(sticker?.classList.contains('-rotate-2')).toBe(false);
    });

    test('the broken pill carries the error icon in a paper circle, and the quiet pill a clock', () => {
        const broken = render(<PageRule color="sky" status={{ tone: 'broken', pill: "Can't reach" }} />).container;
        const quiet = render(<PageRule color="sky" status={{ tone: 'quiet', pill: 'Quiet lately' }} />).container;

        expect(broken.querySelector('span .rounded-full.bg-paper svg.lucide-circle-alert')).toBeTruthy();
        expect(quiet.querySelector('span svg.lucide-clock')).toBeTruthy();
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
