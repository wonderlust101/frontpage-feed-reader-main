// ReaderShellFallback, drawn as the shell is: Add feed beside the sidebar's toggle and at the top of the drawer, none in
// the header's bar; on a Settings page, Settings' sidebar with no Add feed, so nothing jumps as the shell arrives.

import { path } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ReaderShellFallback } from '../../../../src/app/user/_components/reader-shell';

withDom();

afterEach(() => {
    path.name = '/user';
});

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

    test('on a Settings page there is no Add feed, and the sidebar is already Settings\' with its way back to All items', () => {
        path.name = '/user/settings/subscriptions';
        render(<ReaderShellFallback account={<span>Account</span>} />);

        expect(screen.queryAllByRole('button', { name: 'Add feed', hidden: true }).length).toBe(0);
        expect(screen.getAllByRole('link', { name: 'Back to All items', hidden: true }).length).toBeGreaterThan(0);
        expect(screen.getAllByRole('link', { name: 'Subscriptions', hidden: true }).length).toBeGreaterThan(0);
    });
});
