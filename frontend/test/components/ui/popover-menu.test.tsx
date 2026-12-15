// PopoverMenu: following a link in the panel closes it, so it never stays open over the page the link opened (focus let go
// for that page, kept for a link to this one); a modified click or a press on anything else leaves it to the control.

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
            <a href={window.location.pathname}>Here</a>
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

        const link = screen.getByRole('link', { name: 'Settings', hidden: true });

        link.focus();
        fireEvent.click(link);
        expect(panel.matches(':popover-open')).toBe(false);
        // Let go, so the new page can take it.
        expect(document.activeElement === document.body).toBe(true);
    });

    test('a link to this same page closes the panel without letting go of focus', () => {
        const panel = renderMenu();
        const link = screen.getByRole('link', { name: 'Here', hidden: true });

        link.focus();
        fireEvent.click(link);
        expect(panel.matches(':popover-open')).toBe(false);
        expect(document.activeElement === document.body).toBe(false);
    });

    test('a modified click (a new tab or window) leaves the panel open', () => {
        const panel = renderMenu();

        for (const modifier of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey'])
            fireEvent.click(screen.getByRole('link', { name: 'Settings', hidden: true }), { [modifier]: true });

        expect(panel.matches(':popover-open')).toBe(true);
    });

    test('pressing a button in the panel leaves it open', () => {
        const panel = renderMenu();

        fireEvent.click(screen.getByRole('button', { name: 'Stay', hidden: true }));
        expect(panel.matches(':popover-open')).toBe(true);
    });
});
