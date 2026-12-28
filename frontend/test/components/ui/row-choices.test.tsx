// RowChoices: a menu's choices (a page's layout) inline under their own label, "Layout" in a popover and in a sheet (whose
// title names the page), as radios that say which is checked.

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
        [{ kind: 'item', key: 'mark', label: 'Mark All as Read', onSelect: spies.mark }],
        [
            {
                kind: 'choices',
                key: 'layout',
                label: 'Layout',
                items: [option('same', 'Same as Front Page (List)', false), option('list', 'List', false), option('media', 'Media', true), option('cards', 'Cards', false)],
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
    test('the options sit inline under "Layout", one press away, with no submenu to open', async () => {
        renderMenu();
        open();
        await waitFor(() => expect(isFocused(item('Mark All as Read'))).toBe(true));

        const group = screen.getByRole('group', { name: 'Layout' });

        expect(within(group).getAllByRole('menuitemradio').map((option) => [option.textContent, option.getAttribute('aria-checked')])).toEqual([
            ['Same as Front Page (List)', 'false'],
            ['List', 'false'],
            ['Media', 'true'],
            ['Cards', 'false'],
        ]);
        expect(screen.queryByRole('menuitem', { name: 'Layout' })).toBeNull();
        press('ArrowDown');
        expect(isFocused(radio('Same as Front Page (List)'))).toBe(true);
    });

    test('picking a choice closes the menu and runs it', async () => {
        const spies = renderMenu();

        open();
        await waitFor(() => expect(isFocused(item('Mark All as Read'))).toBe(true));
        act(() => radio('Cards').click());

        expect(spies.pick.mock.calls).toEqual([['cards']]);
        expect(screen.getByRole('button', { name: 'Actions for Photos' }).nextElementSibling?.matches(':popover-open')).toBe(false);
    });
});

describe('choices in a sheet', () => {
    test('the options sit inline under "Layout", as radios saying which is checked; focus starts on the first item', async () => {
        setMedia('(pointer: coarse)', true);
        renderMenu();
        open();

        await waitFor(() => expect(isFocused(item('Mark All as Read'))).toBe(true));

        const group = screen.getByRole('group', { name: 'Layout' });

        expect(within(group).getByText('Layout')).toBeTruthy();
        expect(within(group).getAllByRole('menuitemradio').map((option) => [option.textContent, option.getAttribute('aria-checked')])).toEqual([
            ['Same as Front Page (List)', 'false'],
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
        await waitFor(() => expect(isFocused(item('Mark All as Read'))).toBe(true));

        press('ArrowDown');
        expect(isFocused(radio('Same as Front Page (List)'))).toBe(true);
        press('End');
        expect(isFocused(radio('Cards'))).toBe(true);
    });

    test('a choice runs once the sheet has closed', async () => {
        setMedia('(pointer: coarse)', true);

        const spies = renderMenu();

        open();
        await waitFor(() => expect(isFocused(item('Mark All as Read'))).toBe(true));
        act(() => radio('List').click());

        await waitFor(() => expect(spies.pick.mock.calls).toEqual([['list']]));
        expect(document.querySelector('dialog[open]')).toBeNull();
    });

    test('a long page name is the sheet\'s title, whole, above the options\' short "Layout" label', async () => {
        setMedia('(pointer: coarse)', true);
        renderMenu(LONG_NAME);
        open(LONG_NAME);

        await waitFor(() => expect(isFocused(item('Mark All as Read'))).toBe(true));
        expect(screen.getByRole('heading', { name: LONG_NAME })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Layout' })).toBeTruthy();
    });
});
