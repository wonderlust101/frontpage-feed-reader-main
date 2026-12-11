// CategoryRowMenu: the guest's "⋯", with only a colour to change, opens straight on the colour grid (R24); a reader's,
// with a full menu, still opens on its first item.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, jest, test } from 'bun:test';
import { CategoryRowMenu } from '../../../../src/features/categories/components/category-row-menu';

withDom();

describe('CategoryRowMenu', () => {
    // As guest-shell.tsx draws it: no Rename, Delete or anything else, only the colour.
    test('with only a colour to change it opens on the grid, with focus on the current swatch and no menu items', async () => {
        render(<CategoryRowMenu category={{ name: 'Frontend', fieldId: 'sky' }} onRecolor={jest.fn()} />);

        act(() => screen.getByRole('button', { name: 'Color for Frontend' }).click());

        const sky = await screen.findByRole('radio', { name: 'Sky' });

        await waitFor(() => expect(document.activeElement === sky).toBe(true));
        expect((sky as HTMLInputElement).checked).toBe(true);
        expect(screen.getAllByRole('radio')).toHaveLength(9);
        expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
    });

    test('with a full menu it opens on its first item', async () => {
        render(<CategoryRowMenu category={{ name: 'Frontend', fieldId: 'sky' }} onRecolor={jest.fn()} onRename={jest.fn()} onDelete={jest.fn()} />);

        act(() => screen.getByRole('button', { name: 'Actions for Frontend' }).click());

        const rename = await screen.findByRole('menuitem', { name: /Rename/ });

        await waitFor(() => expect(document.activeElement === rename).toBe(true));
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
    });
});
