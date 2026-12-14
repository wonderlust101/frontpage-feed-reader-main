// SortMenu: an icon trigger whose name and tooltip carry the current order.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { SortMenu } from '../../../../src/features/categories/components/sort-menu';

withDom();

describe('SortMenu', () => {
    test('the trigger shows no label, and its name and tooltip carry the current order', () => {
        render(<SortMenu sort="name" onChange={() => {}} />);

        const trigger = screen.getByRole('button', { name: 'Sort: A–Z' });

        expect(trigger.getAttribute('title')).toBe('Sort: A–Z');
        expect(trigger.querySelector('.sr-only')?.textContent).toBe(trigger.textContent);
    });
});
