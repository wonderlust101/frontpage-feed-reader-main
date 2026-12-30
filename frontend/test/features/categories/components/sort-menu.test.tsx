// SortMenu: an icon trigger whose name and tooltip carry the current order.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { SortMenu } from '../../../../src/features/categories/components/sort-menu';

withDom();

describe('SortMenu', () => {
    test('the trigger shows no label, and its name and tooltip carry the current order', () => {
        render(<SortMenu sort="name" onChange={() => {}} />);

        const trigger = screen.getByRole('button', { name: 'Sort: A–Z' });

        expect(trigger.getAttribute('title')).toBe('Sort: A–Z');
        expect(trigger.querySelector('.sr-only')?.textContent).toBe(trigger.textContent);
    });

    test('the menu ticks the current order alone, and hands on the one picked', () => {
        const onChange = mock(() => {});

        render(<SortMenu sort="name" onChange={onChange} />);
        act(() => screen.getByRole('button', { name: 'Sort: A–Z' }).click());

        const ticked = screen.getAllByRole('menuitemradio').filter((item) => item.getAttribute('aria-checked') === 'true');

        expect(ticked.map((item) => item.getAttribute('aria-label') ?? item.textContent)).toEqual(['A–Z']);
        act(() => screen.getByRole('menuitemradio', { name: /^Your order/i }).click());
        expect(onChange.mock.calls).toEqual([['yours']] as never);
    });
});
