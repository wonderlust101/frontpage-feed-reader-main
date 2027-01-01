// Signing out loads the landing page afresh, so nothing of the reader's stays in memory. With no answer from the server the
// reader is out all the same: the page key is gone, and their pages close in place.

import { withDom } from '../../../helpers/dom';
import { pageKeyCookie } from '@frontpage/shared';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readEmailChange, readPendingEmail, readSignInEmail, rememberEmailChange, rememberPendingEmail, rememberSignInEmail } from '../../../../src/features/auth/email-storage';
import { closeReaderPages, useSignedOutHere } from '../../../../src/features/auth/signed-out-here';
import { readBrowserCookie } from '../../../../src/lib/browser-cookie';
import { stubApi, type ApiStub, type StubAnswer } from '../../../helpers/api';
import { navigations, trackNavigations } from '../../../helpers/navigation';

const { SignOutButton } = await import('../../../../src/features/auth/components/sign-out-button');

withDom();

const PAGE_KEY = pageKeyCookie();

// The addresses this browser holds for the reader, while a code or a reset link sent to them still works.
const heldEmails = () => [readEmailChange('user-1'), readPendingEmail(), readSignInEmail()];

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
    rememberEmailChange('user-1', 'new@example.com');
    rememberPendingEmail('ada@example.com');
    rememberSignInEmail('ada@example.com');
    document.cookie = `${PAGE_KEY}=abc; path=/`;
});

afterEach(() => {
    act(() => closeReaderPages(false));
    Reflect.deleteProperty(document, 'cookie');
    document.cookie = `${PAGE_KEY}=; path=/; max-age=0`;
    api.restore();
    sessionStorage.clear();
    localStorage.clear();
});

function Page() {
    return useSignedOutHere() ? <p>Closed</p> : <SignOutButton />;
}

function pressSignOut(...answers: StubAnswer[]) {
    api.answer('POST', '/api/auth/sign-out', ...answers);
    render(<Page />);

    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Sign Out' });

    button.focus();
    fireEvent.click(button);

    return button;
}

describe('SignOutButton', () => {
    test('a sign-out that works forgets the reader’s addresses and loads / in full', async () => {
        pressSignOut({ body: { success: true } });

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(heldEmails()).toEqual([null, null, null]);
        expect(screen.queryByText('Closed')).toBeNull();
    });

    test('the page key is gone at the press, before the server answers', async () => {
        const button = pressSignOut({ body: { success: true }, held: true });

        expect(readBrowserCookie(PAGE_KEY)).toBeFalsy();

        // At work it keeps the focus, and a second press does nothing.
        expect([button.disabled, button.getAttribute('aria-busy'), document.activeElement === button]).toEqual([false, 'true', true]);
        fireEvent.click(button);
        api.release();

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(api.requests.length).toBe(1);
    });

    test('offline the reader is signed out here too: their pages close, with no full load to fail', async () => {
        pressSignOut({ networkError: true });

        expect(await screen.findByText('Closed')).toBeTruthy();
        expect(navigations).toEqual([]);
        expect(heldEmails()).toEqual([null, null, null]);
    });

    // They are out by then, and there is a connection.
    test('when the server fails, it loads / as ever', async () => {
        pressSignOut({ status: 500 });

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(screen.queryByText('Closed')).toBeNull();
        expect(heldEmails()).toEqual([null, null, null]);
    });

    // A request that left before the press may renew the session, and its answer brings the key back.
    test('a page key that came back meanwhile goes again before the reader is told', async () => {
        pressSignOut({ status: 500, held: true });
        document.cookie = `${PAGE_KEY}=abc; path=/`;
        api.release();

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(readBrowserCookie(PAGE_KEY)).toBeFalsy();
    });

    test('if the key can’t be deleted, a failure keeps the button, says why and forgets nothing', async () => {
        Object.defineProperty(document, 'cookie', { configurable: true, get: () => `${PAGE_KEY}=abc`, set: () => {} });
        pressSignOut({ status: 500 });

        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Sign Out' })).toBeTruthy();
        expect(navigations).toEqual([]);
        expect(heldEmails()).toEqual(['new@example.com', 'ada@example.com', 'ada@example.com']);
    });
});
