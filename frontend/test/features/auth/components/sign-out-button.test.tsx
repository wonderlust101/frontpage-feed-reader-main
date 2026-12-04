// Signing out loads the landing page afresh, so nothing of the reader's stays in memory; a failure keeps the button.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { authServer } from '../../../helpers/auth-client';
import { navigations, trackNavigations } from '../../../helpers/navigation';

const { SignOutButton } = await import('../../../../src/features/auth/components/sign-out-button');

withDom();

beforeEach(() => {
    trackNavigations();
});

describe('SignOutButton', () => {
    test('a sign-out that works loads / in full', async () => {
        authServer.answer = { data: { success: true }, error: null };

        const { getByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: /Sign out/ }));

        await waitFor(() => expect(navigations).toEqual(['/']));
    });

    test('a sign-out that fails keeps the button and says why', async () => {
        authServer.answer = { data: null, error: { status: 500 } };

        const { getByRole, findByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: /Sign out/ }));

        expect(await findByRole('alert')).toBeTruthy();
        expect(navigations).toEqual([]);
    });
});
