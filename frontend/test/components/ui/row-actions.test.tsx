// RowActions: a row's "⋯" menu with a mouse (a popover) and on touch (a bottom sheet): arrows, submenus, Escape back,
// choosing an item, and where focus goes. The popover's own light dismiss is the browser's (FRR-52).

import '../../helpers/popover';
import { withDom } from '../../helpers/dom';
import { resetMedia, setMedia } from '../../helpers/media';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, jest, test } from 'bun:test';
import Link from 'next/link';
import { Activity } from 'react';
import { moveActions, RowActions, type RowAction } from '../../../src/components/ui/row-actions';

withDom();

afterEach(resetMedia);

function renderMenu() {
    const spies = { rename: jest.fn(), move: jest.fn(), moveTo: jest.fn(), remove: jest.fn() };
    const groups: RowAction[][] = [
        [
            { kind: 'item', key: 'rename', label: 'Rename', onSelect: spies.rename },
            { kind: 'submenu', key: 'reorder', label: 'Reorder', items: moveActions({ onMove: spies.move, first: true, last: false }, false) },
        ],
        [
            {
                kind: 'submenu',
                key: 'move',
                label: 'Move to Category',
                items: [
                    { kind: 'item', key: 'design', label: 'Design', current: false, onSelect: spies.moveTo },
                    { kind: 'item', key: 'film', label: 'Film', current: true, onSelect: spies.moveTo },
                ],
            },
            { kind: 'item', key: 'delete', label: 'Delete Category…', tone: 'danger', opensDialog: true, onSelect: spies.remove },
        ],
    ];

    // As in the sidebar: the row's link is its Tab stop, and "⋯" beside it has none.
    render(
        <ul>
            <li>
                <Link href="/category/design" data-row-link>
                    Design
                </Link>
                <RowActions label="Actions for Design" groups={groups} triggerTabIndex={-1} />
            </li>
            <li>
                <button type="button">Elsewhere</button>
            </li>
        </ul>,
    );

    return spies;
}

function item(name: string | RegExp): HTMLElement {
    return screen.getByRole('menuitem', { name });
}

function press(key: string): boolean {
    return fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

async function openMenu() {
    act(() => screen.getByRole('button', { name: 'Actions for Design' }).click());
    await waitFor(() => expect(document.activeElement).toBe(item('Rename')));
}

function panel(): HTMLElement {
    const popover = screen.getByRole('button', { name: 'Actions for Design' }).nextElementSibling;

    if (!(popover instanceof HTMLElement))
        throw new Error('no popover beside "⋯"');

    return popover;
}

describe('RowActions with a mouse', () => {
    test('"⋯" opens the menu, named for its row, with focus on the first item', async () => {
        renderMenu();
        await openMenu();

        expect(panel().matches(':popover-open')).toBe(true);
        expect(panel().getAttribute('aria-label')).toBe('Actions for Design');
    });

    // As a menu does: Tab closes it, and the key carries on from "⋯" (here a row's "⋯" with no tab stop: its row).
    test('Tab closes the menu, with focus back out of it for the key to carry on from', async () => {
        renderMenu();
        await openMenu();

        press('Tab');
        expect(panel().matches(':popover-open')).toBe(false);
        expect(document.activeElement === screen.getByRole('link', { name: 'Design' })).toBe(true);
    });

    test('↓ and ↑ move through the items and wrap; Home and End go to the ends', async () => {
        renderMenu();
        await openMenu();

        press('ArrowDown');
        expect(document.activeElement).toBe(item('Reorder'));
        press('End');
        expect(document.activeElement).toBe(item('Delete Category…'));
        press('ArrowDown');
        expect(document.activeElement).toBe(item('Rename'));
        press('ArrowUp');
        expect(document.activeElement).toBe(item('Delete Category…'));
        press('Home');
        expect(document.activeElement).toBe(item('Rename'));
    });

    test('→ opens a submenu at Back; ← and Escape come back to the item that opened it', async () => {
        renderMenu();
        await openMenu();

        press('ArrowDown');
        press('ArrowRight');
        await waitFor(() => expect(document.activeElement).toBe(item('Back')));
        press('ArrowLeft');
        await waitFor(() => expect(document.activeElement).toBe(item('Reorder')));

        press('ArrowRight');
        await waitFor(() => expect(document.activeElement).toBe(item('Back')));
        expect(press('Escape')).toBe(false);
        await waitFor(() => expect(document.activeElement).toBe(item('Reorder')));
        expect(panel().matches(':popover-open')).toBe(true);
    });

    // Next hides the page they leave, and the page's template closes its menus.
    test('left open in a submenu as the reader leaves the page, it opens on its first list again', async () => {
        const groups: RowAction[][] = [[
            { kind: 'item', key: 'rename', label: 'Rename', onSelect: () => {} },
            { kind: 'submenu', key: 'reorder', label: 'Reorder', items: moveActions({ onMove: () => {}, first: true, last: false }, false) },
        ]];
        const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><RowActions label="Actions for Design" groups={groups} /></Activity>;
        const { container, rerender } = render(page('visible'));

        await openMenu();
        act(() => item('Reorder').click());
        await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'Back' })).not.toBeNull());

        const panel = container.querySelector<HTMLElement>('[popover]')!;

        rerender(page('hidden'));
        // The browser tells of the close once the page is hidden.
        act(() => panel.hidePopover());
        rerender(page('visible'));

        await openMenu();
        expect(item('Rename')).toBeTruthy();
        await waitFor(() => expect(document.activeElement === item('Rename')).toBe(true));
    });

    test('Escape in the first list is left to the browser, which closes the popover', async () => {
        renderMenu();
        await openMenu();

        expect(press('Escape')).toBe(true);
    });

    test('a submenu of choices opens on the current one', async () => {
        renderMenu();
        await openMenu();

        act(() => item('Move to Category').focus());
        press('ArrowRight');
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Film' })));
    });

    // Only a submenu's step opens on its checked choice: the first list opens on its first item, as a menu does.
    test('the first list opens on its first item, even with a checked choice in it', async () => {
        const choice = (key: string, label: string, current: boolean): RowAction => ({ kind: 'item', key, label, current, onSelect: () => {} });

        render(<RowActions label="Sort Categories" groups={[[choice('yours', 'Your order', false), choice('name', 'Name', true)]]} />);
        act(() => screen.getByRole('button', { name: 'Sort Categories' }).click());

        await waitFor(() => expect(document.activeElement === screen.getByRole('menuitemradio', { name: 'Your order' })).toBe(true));
    });

    test('a disabled item does nothing; choosing one closes the menu and does it', async () => {
        const spies = renderMenu();

        await openMenu();
        act(() => item('Reorder').click());
        await waitFor(() => expect(item('Move Up')).toBeTruthy());

        act(() => item('Move Up').click());
        expect(spies.move).not.toHaveBeenCalled();
        expect(panel().matches(':popover-open')).toBe(true);

        act(() => item('Move Down').click());
        expect(spies.move).toHaveBeenCalledWith('down');
        expect(panel().matches(':popover-open')).toBe(false);
    });

    test('focus handed back to "⋯" as the menu closes goes on to its row, which is the Tab stop', async () => {
        renderMenu();
        await openMenu();

        act(() => screen.getByRole('button', { name: 'Actions for Design' }).focus());
        act(() => panel().hidePopover());

        expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Design' }));
    });

    test('tabbing out of the menu closes it', async () => {
        renderMenu();
        await openMenu();

        act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus());

        expect(panel().matches(':popover-open')).toBe(false);
    });
});

describe('RowActions on touch', () => {
    test('"⋯" opens a bottom sheet whose list is the menu, named for its row', async () => {
        setMedia('(pointer: coarse)', true);
        renderMenu();

        act(() => screen.getByRole('button', { name: 'Actions for Design' }).click());

        await waitFor(() => expect(document.querySelector('dialog[open]')).not.toBeNull());
        expect(screen.getByRole('menu', { name: 'Actions for Design' })).toBeTruthy();
    });

    test('a chosen item waits for the sheet to close, and runs with focus already on the row', async () => {
        setMedia('(pointer: coarse)', true);

        const spies = renderMenu();
        const seen: { focusedWhenRun: Element | null } = { focusedWhenRun: null };

        spies.remove.mockImplementation(() => (seen.focusedWhenRun = document.activeElement));
        act(() => screen.getByRole('button', { name: 'Actions for Design' }).click());
        await waitFor(() => expect(item('Delete Category…')).toBeTruthy());

        act(() => item('Delete Category…').click());

        await waitFor(() => expect(spies.remove).toHaveBeenCalledTimes(1));
        expect(document.querySelector('dialog[open]')).toBeNull();
        expect(seen.focusedWhenRun).toBe(screen.getByRole('link', { name: 'Design' }));
    });
});
