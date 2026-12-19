// DateHeading: the day, the quiet date and the day's unread count in bold after it, over a stripe in the page colour.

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

        expect(screen.getByRole('heading', { level: 2, name: 'Today Friday, Dec 4 , 3 unread of 4 articles' })).toBeTruthy();
    });

    test('the count follows the date in bold: "Friday, Dec 4 · 3 unread"', () => {
        renderHeading(3);

        const count = screen.getByRole('heading', { level: 2 }).querySelector('[aria-hidden="true"]');

        expect(count?.textContent).toBe(' · 3 unread');
        expect(count?.className).toContain('font-bold');
    });

    test('at 0 the count is gone and nothing follows the date', () => {
        renderHeading(0);

        expect(screen.getByRole('heading', { level: 2 }).querySelector('[aria-hidden="true"]')).toBeNull();
    });

    // Large text on a phone: where a count can't sit beside the day, the date and count drop under it rather than push
    // the page sideways, and the room a count needs stays at 0 unread, so reading the day's last row moves nothing.
    test('wraps the date and count under the day where a count would not fit, the same at any count', () => {
        for (const unread of [3, 0]) {
            const { unmount } = renderHeading(unread);
            const heading = screen.getByRole('heading', { level: 2 });

            expect(['flex-wrap', 'min-h-(--date-heading-h)'].every((name) => heading.classList.contains(name))).toBe(true);
            expect(heading.children[1]?.className).toContain('min-w-[7em]');
            unmount();
        }
    });

    test('the stripe is the given colour', () => {
        renderHeading(1);

        expect(screen.getByRole('heading', { level: 2 }).style.borderBottomColor).toBe(LEMON);
    });
});
