// RowChoices: a menu's choices (a page's layout) as a submenu with a mouse, and inline under their own label in a sheet,
// as radios that say which is checked.

import '../../helpers/popover';
import { withDom } from '../../helpers/dom';
import { resetMedia, setMedia } from '../../helpers/media';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, jest, test } from 'bun:test';
import { RowActions, type RowAction } from '../../../src/components/ui/row-actions';

withDom();

afterEach(resetMedia);

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';

function renderMenu(page = 'Photos') {
    const spies = { mark: jest.fn(), pick: jest.fn() };
    const option = (key: string, label: string, current: boolean): Extract<RowAction, { kind: 'item' }> => ({ kind: 'item', key, label, current, onSelect: () => spies.pick(key) });
    const groups: RowAction[][] = [
        [{ kind: 'item', key: 'mark', label: 'Mark all as read', onSelect: spies.mark }],
        [
            {
                kind: 'choices',
                key: 'layout',
                label: 'Layout',
                sheetLabel: `Layout for ${page}`,
                items: [option('same', 'Same as All items (List)', false), option('list', 'List', false), option('media', 'Media', true), option('cards', 'Cards', false)],
            },
        ],
    ];

    render(<RowActions label={`Actions for ${page}`} sheetTitle={page} groups={groups} />);

    return spies;
}

function item(name: string): HTMLElement {
    return screen.getByRole('menuitem', { name });
}

function radio(name: string): HTMLElement {
    return screen.getByRole('menuitemradio', { name });
}

function press(key: string): boolean {
    return fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

function isFocused(element: HTMLElement): boolean {
    return document.activeElement === element;
}

function open(page = 'Photos') {
    act(() => screen.getByRole('button', { name: `Actions for ${page}` }).click());
}

describe('choices with a mouse', () => {
    async function openOnLayout() {
        renderMenu();
        open();
        await waitFor(() => expect(isFocused(item('Mark all as read'))).toBe(true));
        press('ArrowDown');
        expect(isFocused(item('Layout'))).toBe(true);
    }

    test('"Layout" is a submenu: → opens it on the checked choice, and ← comes back to "Layout"', async () => {
        await openOnLayout();

        expect(item('Layout').getAttribute('aria-haspopup')).toBe('menu');
        press('ArrowRight');
        await waitFor(() => expect(isFocused(radio('Media'))).toBe(true));
        expect(screen.getAllByRole('menuitemradio').map((option) => option.textContent)).toEqual(['Same as All items (List)', 'List', 'Media', 'Cards']);

        press('ArrowLeft');
        await waitFor(() => expect(isFocused(item('Layout'))).toBe(true));
        expect(screen.queryByRole('menuitemradio')).toBeNull();
    });

    test('Escape in the submenu goes back one level, to "Layout", with the menu still open', async () => {
        await openOnLayout();
        press('ArrowRight');
        await waitFor(() => expect(isFocused(radio('Media'))).toBe(true));

        expect(press('Escape')).toBe(false);
        await waitFor(() => expect(isFocused(item('Layout'))).toBe(true));
        expect(screen.getByRole('button', { name: 'Actions for Photos' }).nextElementSibling?.matches(':popover-open')).toBe(true);
    });

    test('picking a choice closes the menu and runs it', async () => {
        const spies = renderMenu();

        open();
        act(() => item('Layout').click());
        await waitFor(() => expect(isFocused(radio('Media'))).toBe(true));
        act(() => radio('Cards').click());

        expect(spies.pick.mock.calls).toEqual([['cards']]);
        expect(screen.getByRole('button', { name: 'Actions for Photos' }).nextElementSibling?.matches(':popover-open')).toBe(false);
    });
});

describe('choices in a sheet', () => {
    test('the options sit inline under "Layout for Photos", as radios saying which is checked; focus starts on the first item', async () => {
        setMedia('(pointer: coarse)', true);
        renderMenu();
        open();

        await waitFor(() => expect(isFocused(item('Mark all as read'))).toBe(true));

        const group = screen.getByRole('group', { name: 'Layout for Photos' });

        expect(within(group).getByText('Layout for Photos')).toBeTruthy();
        expect(within(group).getAllByRole('menuitemradio').map((option) => [option.textContent, option.getAttribute('aria-checked')])).toEqual([
            ['Same as All items (List)', 'false'],
            ['List', 'false'],
            ['Media', 'true'],
            ['Cards', 'false'],
        ]);
        expect(screen.queryByRole('menuitem', { name: 'Layout' })).toBeNull();
    });

    test('the arrow keys reach the inline options', async () => {
        setMedia('(pointer: coarse)', true);
        renderMenu();
        open();
        await waitFor(() => expect(isFocused(item('Mark all as read'))).toBe(true));

        press('ArrowDown');
        expect(isFocused(radio('Same as All items (List)'))).toBe(true);
        press('End');
        expect(isFocused(radio('Cards'))).toBe(true);
    });

    test('a choice runs once the sheet has closed', async () => {
        setMedia('(pointer: coarse)', true);

        const spies = renderMenu();

        open();
        await waitFor(() => expect(isFocused(item('Mark all as read'))).toBe(true));
        act(() => radio('List').click());

        await waitFor(() => expect(spies.pick.mock.calls).toEqual([['list']]));
        expect(document.querySelector('dialog[open]')).toBeNull();
    });

    test('a long page name is the sheet\'s title and the options\' label, whole', async () => {
        setMedia('(pointer: coarse)', true);
        renderMenu(LONG_NAME);
        open(LONG_NAME);

        await waitFor(() => expect(isFocused(item('Mark all as read'))).toBe(true));
        expect(screen.getByRole('heading', { name: LONG_NAME })).toBeTruthy();
        expect(screen.getByRole('group', { name: `Layout for ${LONG_NAME}` })).toBeTruthy();
    });
});
