// "Wasn't you?": the link in the email to an account's old address. Nothing happens until the button is pressed; then the
// old email is back and the reader chooses a password.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { AuthGuestLink, AuthHeading, AuthStepProvider, AuthSwitchLink } from '../../../../src/features/auth/components/auth-step-frame';
import { UNDO_EMAIL_HEADINGS } from '../../../../src/features/auth/headings';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { authChanges, authServer } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';

const { UndoEmailChangeForm } = await import('../../../../src/features/auth/components/undo-email-change-form');

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
    window.history.replaceState(null, '', '/undo-email-change#token=secret');
});

afterEach(() => {
    api.restore();
    window.history.replaceState(null, '', '/');
});

function open() {
    render(
        <AuthStepProvider>
            <AuthHeading {...UNDO_EMAIL_HEADINGS.default} />
            <UndoEmailChangeForm />
            <AuthSwitchLink target={{ prompt: 'Was it you?', label: 'Sign In', href: '/sign-in' }} />
            <AuthGuestLink show />
        </AuthStepProvider>,
    );
}

const press = () => fireEvent.click(screen.getByRole('button', { name: 'Take My Account Back' }));

const refusal = (status: number, code: string) => ({ status, body: { error: { code, message: '', retryable: false } } });

describe('the link that takes an account back', () => {
    test('opening it asks for nothing: some inboxes open links on their own', () => {
        open();

        expect(screen.getByRole('heading', { name: 'Take Your Account Back' })).toBeTruthy();
        expect(api.requests).toEqual([]);
    });

    test('the button brings the old email back, then a password signs the reader in', async () => {
        api.answer('POST', '/api/email-undo', { body: { email: 'ada@example.com', passwordToken: 'for-the-password' } });
        authServer.answer = { data: {}, error: null };
        open();
        press();

        const password = await screen.findByLabelText('Password');

        expect(api.requests[0]?.body).toEqual({ token: 'secret', deletesNewAccount: false });
        expect(screen.getByRole('heading', { name: 'Choose a New Password' })).toBeTruthy();
        expect(document.activeElement).toBe(password);
        // No way around it: without a password the account opens nowhere else.
        expect(screen.queryByRole('link', { name: 'Sign In' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Read as a Guest' })).toBeNull();

        fireEvent.change(password, { target: { value: 'nobody else knows this' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save and Start Reading' }));

        await waitFor(() => expect(fullLoads).toEqual(['/all']));
        expect(authChanges).toEqual([
            { route: 'resetPassword', body: { newPassword: 'nobody else knows this', token: 'for-the-password' } },
            { route: 'signIn', body: { email: 'ada@example.com', password: 'nobody else knows this' } },
        ]);
    });

    // On a shared computer, the history would hand it to the next person for days.
    test('the token leaves the address as the page opens, and the button still works', async () => {
        api.answer('POST', '/api/email-undo', { body: { email: 'ada@example.com', passwordToken: 'for-the-password' } });
        open();

        expect(window.location.href).toEndWith('/undo-email-change');
        press();
        await screen.findByRole('heading', { name: 'Choose a New Password' });
        expect(api.requests[0]?.body).toEqual({ token: 'secret', deletesNewAccount: false });
    });

    test('loaded again it asks for the link once more, which works in the same tab', async () => {
        window.history.replaceState(null, '', '/undo-email-change');
        open();

        expect(screen.getByRole('heading', { name: 'Open Your Link Again' })).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();

        // Only what follows the # differs, so the browser loads nothing.
        act(() => {
            window.history.replaceState(null, '', '/undo-email-change#token=once-more');
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        });

        expect(screen.getByRole('heading', { name: 'Take Your Account Back' })).toBeTruthy();
        expect(window.location.href).toEndWith('/undo-email-change');
        api.answer('POST', '/api/email-undo', { body: { email: 'ada@example.com', passwordToken: 'for-the-password' } });
        press();
        await screen.findByRole('heading', { name: 'Choose a New Password' });
        expect(api.requests[0]?.body).toEqual({ token: 'once-more', deletesNewAccount: false });
    });

    test('a newer link opened where an old one failed gets its own try', async () => {
        api.answer('POST', '/api/email-undo', refusal(404, 'undo_link_invalid'));
        open();
        press();
        await screen.findByRole('heading', { name: 'This Link No Longer Works' });

        act(() => {
            window.history.replaceState(null, '', '/undo-email-change#token=newer');
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        });

        expect(screen.getByRole('button', { name: 'Take My Account Back' })).toBeTruthy();
    });

    test('a link that is used or too old says so, and offers a reset', async () => {
        api.answer('POST', '/api/email-undo', refusal(404, 'undo_link_invalid'));
        open();
        press();

        expect(await screen.findByRole('heading', { name: 'This Link No Longer Works' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Reset Your Password' }).getAttribute('href')).toBe('/forgot-password');
        expect(screen.queryByRole('button', { name: 'Take My Account Back' })).toBeNull();
    });

    test('another account with the old email: says what to do, and the button works again afterwards', async () => {
        api.answer('POST', '/api/email-undo', refusal(409, 'old_email_taken'), { networkError: true });
        open();
        press();

        await screen.findByText(/You’ve started another account with that email since/);
        press();
        await screen.findByText(/isn’t answering right now/);
        expect(api.requests).toHaveLength(2);
    });

    test('a newer account that would be deleted: nothing goes before the reader has read that and pressed again', async () => {
        api.answer('POST', '/api/email-undo', refusal(409, 'old_email_started'), { body: { email: 'ada@example.com', passwordToken: 'for-the-password' } });
        open();
        press();

        await screen.findByText(/Taking yours back deletes that one/);
        expect(screen.queryByRole('button', { name: 'Take My Account Back' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Delete It and Take Mine Back' }));

        await screen.findByRole('heading', { name: 'Choose a New Password' });
        expect(api.requests.map(({ body }) => (body as { deletesNewAccount: boolean }).deletesNewAccount)).toEqual([false, true]);
    });

    test('two presses send one request', async () => {
        api.answer('POST', '/api/email-undo', { ...refusal(404, 'undo_link_invalid'), held: true });
        open();
        press();
        fireEvent.click(screen.getByRole('button', { name: 'Taking It Back…' }));
        api.release();

        await screen.findByRole('heading', { name: 'This Link No Longer Works' });
        expect(api.requests).toHaveLength(1);
    });
});
