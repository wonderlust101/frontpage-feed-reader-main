// The forgot-password page's ways out: a signed-in reader (from Account) goes back there; anyone else can sign in or read.

import { withDom } from '../../../helpers/dom';
import { authSession } from '../../../helpers/auth-client';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'bun:test';
import { AuthGuestLink, AuthStepProvider, AuthSwitchLink } from '../../../../src/features/auth/components/auth-step-frame';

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
