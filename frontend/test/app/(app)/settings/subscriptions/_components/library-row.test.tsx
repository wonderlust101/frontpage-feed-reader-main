// The shared row parts: the layout named as it is (own in ink, followed with "from <parent>"), the unread count's
// name, the icon tile's letter, and the category tape's colour or grey.

import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { CATEGORY_COLORS } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { IconTile, RowLayout, UnreadCount } from '../../../../../../src/app/(app)/settings/subscriptions/_components/library-row';
import { CategoryTape } from '../../../../../../src/app/(app)/settings/subscriptions/_components/category-tape';

withDom();

describe('RowLayout', () => {
    test('a row\'s own layout is named plainly, in ink', () => {
        render(<RowLayout layout={{ layout: 'cards', own: 'cards', parent: { name: 'Design', layout: 'list' } }} />);

        const layout = screen.getByTitle('Cards layout');

        expect(layout.hasAttribute('data-own')).toBe(true);
        expect(layout.textContent).toBe('Cards layout');
    });

    test('a followed layout says where it comes from, muted', () => {
        render(<RowLayout layout={{ layout: 'list', own: null, parent: { name: 'Design', layout: 'list' } }} />);

        const layout = screen.getByTitle('List, from Design');

        expect(layout.hasAttribute('data-own')).toBe(false);
        // A screen reader hears what the column is, as the eye reads it from the column label.
        expect(layout.textContent).toBe('List layout, from Design');
    });
});

describe('UnreadCount', () => {
    test('reads as "14 unread"', () => {
        const { container } = render(<UnreadCount count={14} />);

        expect(container.textContent).toBe('14\u00a0unread');
    });
});

describe('IconTile', () => {
    test('with no icon, shows the letter', () => {
        const { container } = render(<IconTile iconUrl={null} initial="A" color="red" />);

        expect(container.textContent).toBe('A');
        expect(container.querySelector('img') === null).toBe(true);
    });
});

describe('CategoryTape', () => {
    test('a category without a colour gets grey tape', () => {
        render(<CategoryTape name="Misc" color={null} />);

        expect(screen.getByText('Misc').hasAttribute('data-plain')).toBe(true);
    });

    test('every category colour paints its tape', () => {
        for (const color of CATEGORY_COLORS) {
            const { container, unmount } = render(<CategoryTape name={color} color={color} />);
            const tape = container.querySelector<HTMLElement>('.lib-tape');

            expect([color, tape?.hasAttribute('data-plain'), tape?.style.getPropertyValue('--tape') !== '']).toEqual([color, false, true]);
            unmount();
        }
    });
});
