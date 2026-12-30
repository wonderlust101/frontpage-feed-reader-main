// The forgot-password page: its ways out (a signed-in reader, from Account, goes back there; anyone else can sign in or
// read), and asking for the link.

import { withDom } from '../../../helpers/dom';
import { authChanges, authServer, authSession } from '../../../helpers/auth-client';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { AuthGuestLink, AuthStepProvider, AuthSwitchLink } from '../../../../src/features/auth/components/auth-step-frame';
import { readSignInEmail } from '../../../../src/features/auth/email-storage';

const { ForgotPasswordForm } = await import('../../../../src/features/auth/components/forgot-password-form');

withDom();

afterEach(() => {
    authSession.answer = { data: null, error: null };
});

function renderPage() {
    render(
        <AuthStepProvider>
            <AuthSwitchLink target={{ prompt: 'Remembered it?', label: 'Sign In', href: '/sign-in' }} />
            <ForgotPasswordForm />
            <AuthGuestLink show />
        </AuthStepProvider>,
    );

    return screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]);
}

test('signed in: back to Account, and no offer to read as a guest', () => {
    authSession.answer = { data: { user: { email: 'ada@example.com' } }, error: null };

    expect(renderPage()).toEqual([['Back to Account', '/settings/account']]);
});

test('signed out: Sign In, and reading as a guest', () => {
    expect(renderPage()).toEqual([['Sign In', '/sign-in'], ['Read as a Guest', '/all']]);
});

describe('asking for the link', () => {
    const field = () => screen.getByLabelText<HTMLInputElement>('Email');

    async function ask(email: string) {
        fireEvent.input(field(), { target: { value: email } });
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' })));
    }

    afterEach(() => localStorage.clear());

    // The auth server would resolve a relative one against the API's own domain.
    test('it leads to the page on this site, in full, and the answer never tells who has an account', async () => {
        renderPage();
        await ask('ada@example.com');

        expect(await screen.findByText(/Sent to ada@example\.com/)).toBeTruthy();
        expect(screen.getByText(/^If that address has an account/)).toBeTruthy();
        expect(authChanges).toEqual([{ route: 'requestPasswordReset', body: { email: 'ada@example.com', redirectTo: 'http://localhost:3000/reset-password' } }]);
        expect(readSignInEmail()).toBe('ada@example.com');
    });

    test('another address can be tried, starting from the last one', async () => {
        renderPage();
        await ask('ada@example.com');
        fireEvent.click(await screen.findByRole('button', { name: 'Use Another Email' }));

        await waitFor(() => expect(document.activeElement === field()).toBe(true));
        expect(field().value).toBe('ada@example.com');
    });

    test('a link that can’t be sent says why, and keeps the address', async () => {
        authServer.answer = { data: null, error: { status: 500 } };
        renderPage();
        await ask('ada@example.com');

        expect(await screen.findByText('Couldn’t send the link.')).toBeTruthy();
        expect(field().value).toBe('ada@example.com');
        expect(readSignInEmail()).toBeNull();
    });
});
