// The forgot-password page: its ways out (a signed-in reader, from Account, goes back there; anyone else can sign in or
// read), and asking for the link.

import { withDom } from '../../../helpers/dom';
import { authChanges, authServer, authSession } from '../../../helpers/auth-client';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { Activity } from 'react';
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

    const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><AuthStepProvider><ForgotPasswordForm /></AuthStepProvider></Activity>;

    // Next keeps the page, hidden: the link it speaks of may be used or over by then.
    test('a later visit asks for an address again, with the last one filled in', async () => {
        const { rerender } = render(page('visible'));

        await ask('ada@example.com');
        await screen.findByText(/Sent to ada@example\.com/);
        rerender(page('hidden'));
        rerender(page('visible'));

        expect(screen.queryByText(/Sent to/)).toBeNull();
        expect(field().value).toBe('ada@example.com');
    });

    test('sent after the reader has left the page, it is no different', async () => {
        const answered = Promise.withResolvers<void>();

        authServer.answer = () => answered.promise.then(() => ({ data: { status: true }, error: null }));

        const { rerender } = render(page('visible'));

        await ask('ada@example.com');
        rerender(page('hidden'));
        await act(async () => answered.resolve());
        await waitFor(() => expect(readSignInEmail()).toBe('ada@example.com'));
        rerender(page('visible'));

        expect(screen.queryByText(/Sent to/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Send Reset Link' })).toBeTruthy();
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
