// The checkbox's name is its label alone, and its hint the description: both are in one <label>, so a press on either counts.

import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Checkbox } from '../../../src/components/ui/checkbox';

withDom();

describe('Checkbox', () => {
    test('a screen reader hears the label, then the hint once', () => {
        render(<Checkbox id="others" label="Sign out other devices" hint="Good if someone knows your password." />);

        const box = screen.getByRole('checkbox', { name: 'Sign out other devices' });

        expect(document.getElementById(box.getAttribute('aria-describedby')!)?.textContent).toBe('Good if someone knows your password.');
    });

    test('a press on the hint ticks it', () => {
        render(<Checkbox id="others" label="Sign out other devices" hint="Good if someone knows your password." />);
        fireEvent.click(screen.getByText('Good if someone knows your password.'));

        expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true);
    });
});
