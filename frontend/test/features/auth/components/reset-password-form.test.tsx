// Choosing a new password from a reset link: where it leads, what a dead link says, and that the token leaves the address.

import { withDom } from '../../../helpers/dom';
import { authChanges, authServer } from '../../../helpers/auth-client';
import { navigations, replacements, trackNavigations } from '../../../helpers/navigation';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test } from 'bun:test';
import { AuthHeading, AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { RESET_PASSWORD_HEADINGS } from '../../../../src/features/auth/headings';

const { ResetPasswordForm } = await import('../../../../src/features/auth/components/reset-password-form');

withDom();

beforeEach(() => {
    trackNavigations();
    authServer.answer = { data: { status: true }, error: null };
    authChanges.length = 0;
    window.history.replaceState(null, '', '/reset-password?token=t0ken');
});

const field = () => screen.getByLabelText<HTMLInputElement>('New password');

async function save(password: string) {
    render(
        <AuthStepProvider>
            <AuthHeading {...RESET_PASSWORD_HEADINGS.choose} />
            <ResetPasswordForm token="t0ken" />
        </AuthStepProvider>,
    );
    fireEvent.input(field(), { target: { value: password } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Save New Password' })));
}

test('a new password is saved with the link’s token, then the reader signs in with it; the token leaves the address', async () => {
    await save('a brand new password');

    // In place of this page: Back must not lead to a used link.
    await waitFor(() => expect(replacements).toEqual(['/sign-in?reset=1']));
    expect(authChanges).toEqual([{ route: 'resetPassword', body: { newPassword: 'a brand new password', token: 't0ken' } }]);
    expect(window.location.search).toBe('');
});

test('a short password is refused before it is sent', async () => {
    await save('short');

    expect(await screen.findByText('Use at least 8 characters.')).toBeTruthy();
    expect(authChanges).toEqual([]);
});

test('a used link says so, offers a new one, and keeps the password, which wasn’t the mistake', async () => {
    authServer.answer = { data: null, error: { status: 400, code: 'INVALID_TOKEN' } };
    await save('a brand new password');

    expect(await screen.findByText(/This reset link has expired or was already used/)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This Link No Longer Works');
    expect(screen.getByRole('link', { name: 'Get a New Link' }).getAttribute('href')).toBe('/forgot-password');
    expect(field().value).toBe('a brand new password');
    expect(navigations).toEqual([]);
});

test('any other failure offers no new link, which wouldn’t help', async () => {
    authServer.answer = { data: null, error: { status: 429 } };
    await save('a brand new password');

    expect(await screen.findByText(/Couldn’t change your password/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Get a New Link' })).toBeNull();
});

test('opening the page leaves the focus alone', async () => {
    render(<ResetPasswordForm token="t0ken" />);
    await act(async () => Bun.sleep(5));

    expect(document.activeElement === document.body).toBe(true);
});
