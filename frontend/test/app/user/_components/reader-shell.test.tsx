// ReaderShellFallback, drawn as the shell is: Add feed beside the sidebar's toggle and at the top of the drawer, none in
// the header's bar.

import '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ReaderShellFallback } from '../../../../src/app/user/_components/reader-shell';

withDom();

describe('ReaderShellFallback', () => {
    test('Add feed sits beside the sidebar toggle, not in the header', () => {
        render(<ReaderShellFallback account={<span>Account</span>} />);

        const firstRow = screen.getByRole('complementary', { name: 'Sidebar' }).firstElementChild as HTMLElement;
        const inHeaderBar = within(screen.getByRole('banner'))
            .queryAllByRole('button', { name: 'Add feed', hidden: true })
            .filter((button) => !button.closest('dialog'));

        // The list's own copy is the drawer's (hidden from lg up, where the sidebar shows).
        expect(within(firstRow).getAllByRole('button').length).toBe(2);
        expect(within(firstRow).getByRole('button', { name: 'Sidebar' }).nextElementSibling?.contains(within(firstRow).getByRole('button', { name: 'Add feed' }))).toBe(true);
        expect(inHeaderBar.length).toBe(0);
    });
});
