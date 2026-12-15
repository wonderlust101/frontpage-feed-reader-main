// PopoverMenu: following a link in the panel closes it, so it never stays open over the page the link opened; a press
// on anything else in it leaves it to the control.

import '../../helpers/popover';
import '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import Link from 'next/link';
import { PopoverMenu } from '../../../src/components/ui/popover-menu';

withDom();

function renderMenu() {
    render(
        <PopoverMenu label="Account" trigger="Account" triggerClassName="" placement="below">
            <Link href="/user/settings">Settings</Link>
            <button type="button">Stay</button>
        </PopoverMenu>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Account' }));

    return screen.getByRole('dialog', { name: 'Account', hidden: true });
}

describe('PopoverMenu', () => {
    test('following a link in the panel closes it', () => {
        const panel = renderMenu();

        expect(panel.matches(':popover-open')).toBe(true);
        fireEvent.click(screen.getByRole('link', { name: 'Settings', hidden: true }));
        expect(panel.matches(':popover-open')).toBe(false);
    });

    test('pressing a button in the panel leaves it open', () => {
        const panel = renderMenu();

        fireEvent.click(screen.getByRole('button', { name: 'Stay', hidden: true }));
        expect(panel.matches(':popover-open')).toBe(true);
    });
});
