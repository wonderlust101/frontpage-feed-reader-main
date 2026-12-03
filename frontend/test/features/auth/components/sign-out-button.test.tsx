// Signing out loads the landing page afresh, so nothing of the reader's stays in memory; a failure keeps the button.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { navigations, trackNavigations } from '../../../helpers/navigation';

// What the auth server answers the next sign-out; the client itself is stubbed, so nothing reaches a network.
let answer: { data: unknown; error: { status: number } | null } = { data: null, error: null };

mock.module('../../../../src/features/auth/auth-client', () => ({ authClient: { signOut: async () => answer } }));

const { SignOutButton } = await import('../../../../src/features/auth/components/sign-out-button');

withDom();

beforeEach(() => {
    trackNavigations();
});

describe('SignOutButton', () => {
    test('a sign-out that works loads / in full', async () => {
        answer = { data: { success: true }, error: null };

        const { getByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: /Sign out/ }));

        await waitFor(() => expect(navigations).toEqual(['/']));
    });

    test('a sign-out that fails keeps the button and says why', async () => {
        answer = { data: null, error: { status: 500 } };

        const { getByRole, findByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: /Sign out/ }));

        expect(await findByRole('alert')).toBeTruthy();
        expect(navigations).toEqual([]);
    });
});
