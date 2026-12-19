// ShellFallback draws only what both shells share: no Add feed, no list and nothing at the header's end (an account, a
// guest's sign-in), so neither visitor's shell moves what it drew; on a Settings page, Settings' sidebar already.

import { path } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ShellFallback } from '../../../../src/app/(app)/_components/shell-fallback';

withDom();

afterEach(() => {
    path.name = '/feed';
});

describe('ShellFallback', () => {
    test('has no Add feed, no account and only the toggle on the sidebar\'s first row', () => {
        render(<ShellFallback />);

        const firstRow = screen.getByRole('complementary', { name: 'Sidebar' }).firstElementChild as HTMLElement;

        expect(screen.queryAllByRole('button', { name: 'Add feed', hidden: true }).length).toBe(0);
        expect(within(firstRow).getAllByRole('button').length).toBe(1);
        within(firstRow).getByRole('button', { name: 'Sidebar' });
        expect(screen.queryAllByRole('link', { name: /sign in|create account|settings/i, hidden: true }).length).toBe(0);
    });

    test('on a Settings page the sidebar is already Settings\' with its way back to All items', () => {
        path.name = '/settings/subscriptions';
        render(<ShellFallback />);

        expect(screen.queryAllByRole('button', { name: 'Add feed', hidden: true }).length).toBe(0);
        expect(screen.getAllByRole('link', { name: 'Back to All items', hidden: true }).length).toBeGreaterThan(0);
        expect(screen.getAllByRole('link', { name: 'Subscriptions', hidden: true }).length).toBeGreaterThan(0);
    });
});
