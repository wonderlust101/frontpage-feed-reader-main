// DateHeading: the day, the quiet date and an unread pill that keeps its box at 0, over a stripe in the page colour.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { DateHeading } from '../../../../src/features/items/components/date-heading';
import type { DayGroup } from '../../../../src/features/items/day-groups';

withDom();

const TODAY: DayGroup = { key: 'today', kind: 'today', label: 'Today', range: 'Friday, Dec 4', items: [] };
const LEMON = 'var(--color-field-lemon)';

function renderHeading(unread: number) {
    return render(<DateHeading group={TODAY} stripe={LEMON} unread={unread} spokenCount="3 unread of 4 articles" />);
}

describe('DateHeading', () => {
    test('is an h2 whose name is the day, the date and the spoken count', () => {
        renderHeading(3);

        expect(screen.getByRole('heading', { level: 2, name: 'Today Friday, Dec 4 3 unread of 4 articles' })).toBeTruthy();
    });

    test('the pill reads the unread count', () => {
        renderHeading(3);

        expect(screen.getByRole('heading', { level: 2 }).querySelector('[aria-hidden="true"]')?.textContent).toBe('3');
    });

    test('at 0 the pill is empty but still in the document, so its box is kept', () => {
        renderHeading(0);

        const pill = screen.getByRole('heading', { level: 2 }).querySelector('[aria-hidden="true"]');

        expect(pill).not.toBeNull();
        expect(pill?.textContent).toBe('');
    });

    test('the stripe is the given colour', () => {
        renderHeading(1);

        expect(screen.getByRole('heading', { level: 2 }).style.borderBottomColor).toBe(LEMON);
    });

    test('"No color" draws the page rule\'s thin ink line, not the pale fill, in the same box', () => {
        render(<DateHeading group={TODAY} stripe="var(--color-field-none)" unread={1} spokenCount="1 unread" />);

        const { style } = screen.getByRole('heading', { level: 2 });

        expect([style.borderBottomColor, style.borderBottomWidth, style.paddingBottom]).toEqual(['var(--color-rule)', '1.5px', 'calc(0.5rem + 1.5px)']);
    });
});
