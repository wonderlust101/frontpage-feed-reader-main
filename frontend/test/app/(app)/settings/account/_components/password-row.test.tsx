// The password row, opened and saved in place: what is sent, what the reader sees and hears, and that nothing typed stays.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer, changedFrom } from '../../../../../helpers/auth-client';
import { renderAccountPage, THIS_DEVICE } from '../../../../../helpers/account-page';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { fullLoads, search, trackNavigations } from '../../../../../helpers/navigation';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

withDom();

let api: ApiStub;

beforeEach(() => {
    // The devices row reads its list again when the page is come back to.
    api = stubApi();
    api.answer('GET', '/api/devices', { body: { devices: [THIS_DEVICE] } });

    afterEach(() => api.restore());
    trackNavigations();
    authServer.answer = { data: { token: null }, error: null };
    authChanges.length = 0;
});

const current = () => screen.getByLabelText<HTMLInputElement>('Current password');
const next = () => screen.getByLabelText<HTMLInputElement>('New password');
const otherDevices = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /^Sign out other devices/ });
const openButton = () => screen.getByRole('button', { name: 'Change Password' });
const passwordInputs = () => document.querySelectorAll('input[type="password"]').length;

function openWith(currentPassword: string, newPassword: string) {
    fireEvent.click(openButton());
    fireEvent.change(current(), { target: { value: currentPassword } });
    fireEvent.change(next(), { target: { value: newPassword } });
}

function submit() {
    fireEvent.submit(current().form!);
}

describe('opening and closing', () => {
    test('opening it closes the name row, and the current password gets the focus', () => {
        renderAccountPage();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
        fireEvent.click(openButton());

        expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
        expect(document.activeElement === current()).toBe(true);
    });

    test.each([
        ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
        ['Escape', () => fireEvent.keyDown(next(), { key: 'Escape' })],
    ])('%s takes the typed passwords off the page and returns focus to the row’s button', (_, close) => {
        renderAccountPage();
        openWith('old password', 'a new password');
        close();

        expect(passwordInputs()).toBe(0);
        expect(document.activeElement === openButton()).toBe(true);

        fireEvent.click(openButton());
        expect(current().value + next().value).toBe('');
    });

    test('leaving the page takes them off too', async () => {
        const page = renderAccountPage();

        openWith('old password', 'a new password');
        page.leave();

        await waitFor(() => expect(passwordInputs()).toBe(0));
    });

    test('tells a password manager whose password it is, without showing it or taking the focus', () => {
        renderAccountPage();
        fireEvent.click(openButton());

        const username = document.querySelector<HTMLInputElement>('input[autocomplete="username"]');

        expect(username?.value).toBe('ada@example.com');
        expect(username?.hidden).toBe(true);
        expect(document.activeElement === current()).toBe(true);
    });
});

describe('opened from Ctrl K (?open=password)', () => {
    afterEach(() => {
        search.params = new URLSearchParams();
        history.replaceState(null, '', '/all');
    });

    test('the form is open with the current password focused, and the address is cleaned, so a refresh leaves it closed', () => {
        history.replaceState(null, '', '/settings/account?open=password');
        search.params = new URLSearchParams('open=password');
        renderAccountPage();

        expect(document.activeElement === current()).toBe(true);
        expect(window.location.pathname + window.location.search).toBe('/settings/account');
    });

    test('anything else opens nothing', () => {
        search.params = new URLSearchParams('open=name');
        renderAccountPage();

        expect(passwordInputs()).toBe(0);
    });
});

describe('changing it', () => {
    test.each([
        [true, 'Password changed. Other devices are signed out.', 'Changed just now. Other devices are signed out.'],
        [false, 'Password changed.', 'Changed just now'],
    ])('sends it once with "sign out other devices" (on at first) as %p, closes, and says so aloud and on the row', async (signsOut, message, note) => {
        const { said } = renderAccountPage();

        openWith('old password', 'a new password');
        expect(otherDevices().checked).toBe(true);

        if (!signsOut)
            fireEvent.click(otherDevices());

        submit();
        submit();
        await screen.findByText(note);

        expect(authChanges).toEqual([
            { route: 'changePassword', body: { currentPassword: 'old password', newPassword: 'a new password', revokeOtherSessions: signsOut } },
        ]);
        expect(said).toEqual([message]);
        expect(passwordInputs()).toBe(0);
        // What it takes to change it is no news just after changing it.
        expect(screen.queryByText('You’ll need your current one to change it.')).toBeNull();
        expect(document.activeElement === openButton()).toBe(true);
    });

    test('opening the row again takes "Changed just now" away', async () => {
        renderAccountPage();
        openWith('old password', 'a new password');
        submit();
        await screen.findByText(/^Changed just now/);
        fireEvent.click(openButton());

        expect(screen.queryByText(/^Changed just now/)).toBeNull();
    });

    test('a new password under 8 characters is refused under its field, and nothing is sent', async () => {
        renderAccountPage();
        openWith('old password', 'short');
        submit();

        expect(await screen.findByText('Use at least 8 characters.')).toBeTruthy();
        expect(authChanges).toHaveLength(0);
    });

    test('Cancel, Escape and the checkbox wait while it is being changed', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: unknown; error: null }>();

        authServer.answer = () => promise;
        renderAccountPage();
        openWith('old password', 'a new password');
        submit();
        await screen.findByRole('button', { name: 'Saving…' });
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        fireEvent.keyDown(next(), { key: 'Escape' });

        expect(current().readOnly && next().readOnly).toBe(true);
        fireEvent.click(otherDevices());
        expect(otherDevices().checked).toBe(true);
        resolve({ data: { token: null }, error: null });
        expect(await screen.findByText(/^Changed just now/)).toBeTruthy();
    });

    test('a wrong current password says so under its field, aloud too, and empties only that one', async () => {
        const { said } = renderAccountPage();

        authServer.answer = { data: null, error: { status: 400, code: 'INVALID_PASSWORD' } };
        openWith('not it', 'a new password');
        submit();

        expect(await screen.findByText('That’s not your current password. Try again.')).toBeTruthy();
        expect([current().value, next().value]).toEqual(['', 'a new password']);
        expect(document.activeElement === current()).toBe(true);
        expect(said).toEqual(['That’s not your current password. Try again.']);
    });

    test('a wrong password answered after the page was left is told in a toast, so nobody thinks it changed', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: null; error: { status: number; code: string } }>();
        const page = renderAccountPage();

        authServer.answer = () => promise;
        openWith('not it', 'a new password');
        submit();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        page.leave();
        resolve({ data: null, error: { status: 400, code: 'INVALID_PASSWORD' } });

        await waitFor(() => expect(page.toast.shown).toBe('error: Couldn’t change your password. That’s not your current password. Try again.'));
    });

    test.each([
        ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
        ['a server error', { data: null, error: { status: 500 } }],
    ])('%s empties nothing, so trying again is one press', async (_, answer) => {
        authServer.answer = answer;
        renderAccountPage();
        openWith('old password', 'a new password');
        submit();

        await screen.findByRole('group', { name: 'Couldn’t change your password.' });
        expect([current().value, next().value]).toEqual(['old password', 'a new password']);
    });

    test('too many guesses says how long to wait, above the form', async () => {
        authServer.answer = { data: null, error: { status: 429 }, wait: 287 };
        renderAccountPage();
        openWith('not it', 'a new password');
        submit();

        expect(await screen.findByText('That’s a lot of tries in a row. Try again in 5 minutes.')).toBeTruthy();
        expect(screen.getByText('Couldn’t change your password.')).toBeTruthy();
    });

    test('an ended session leaves for the guest page instead of showing an error', async () => {
        authServer.answer = { data: null, error: { status: 401, code: 'UNAUTHORIZED' } };
        renderAccountPage();
        openWith('old password', 'a new password');
        submit();

        await waitFor(() => expect(fullLoads).toHaveLength(1));
        expect(fullLoads[0]).toStartWith('/signed-out?next=');
        expect(screen.queryByText('Couldn’t change your password.')).toBeNull();
    });
});

// The API refuses it once somebody else has signed in, in another tab: it would change their account.
test('the change says whose page it came from', async () => {
    changedFrom.length = 0;
    renderAccountPage();
    openWith('old password', 'a new password');
    submit();

    await waitFor(() => expect(changedFrom).toEqual(['user-1']));
});
