// Signing in lands on `next` with a full page load, so nothing Next kept while signed out (a cached redirect back to
// /sign-in, the last reader's hidden pages) survives; a refused sign-in stays on the form.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readPendingEmail } from '../../../../src/features/auth/email-storage';
import { authChanges, authServer, codeSending } from '../../../helpers/auth-client';
import { fullLoads, navigations, trackNavigations } from '../../../helpers/navigation';

const { SignInForm } = await import('../../../../src/features/auth/components/sign-in-form');

withDom();

beforeEach(() => {
    trackNavigations();
});

afterEach(() => sessionStorage.clear());

function signIn() {
    const view = render(<SignInForm next="/category/design" arrival={null} />);

    fireEvent.change(view.getByLabelText('Email'), { target: { value: 'reader@example.test' } });
    fireEvent.change(view.container.querySelector('#password') as HTMLInputElement, { target: { value: 'correct horse battery staple 42' } });
    fireEvent.submit(view.getByRole('button', { name: 'Sign In' }).closest('form') as HTMLFormElement);

    return view;
}

describe('SignInForm', () => {
    test('signing in loads next in full, and the button stays busy while it loads', async () => {
        authServer.answer = { data: { user: {} }, error: null };

        const view = signIn();

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
        expect(authChanges).toEqual([{ route: 'signIn', body: { email: 'reader@example.test', password: 'correct horse battery staple 42' } }]);
        expect(view.getByRole('button', { name: /Signing In/ }).getAttribute('aria-busy')).toBe('true');
    });

    test('a refused sign-in stays on the form and says why', async () => {
        authServer.answer = { data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' } };

        const view = signIn();

        expect(await view.findByText('Couldn’t sign you in.')).toBeTruthy();
        expect(navigations).toEqual([]);
    });

    test('only a wrong password is emptied: a failure that isn’t its fault keeps it for the next try', async () => {
        authServer.answer = { data: null, error: { status: 503 } };

        const view = signIn();
        const password = () => (view.container.querySelector('#password') as HTMLInputElement).value;

        await view.findByText('Couldn’t sign you in.');
        expect(password()).toBe('correct horse battery staple 42');

        authServer.answer = { data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' } };
        fireEvent.submit(view.getByRole('button', { name: 'Sign In' }).closest('form') as HTMLFormElement);
        await waitFor(() => expect(password()).toBe(''));
    });

    test('refused twice, the alert never leaves the form, and the second one takes focus again', async () => {
        authServer.answer = { data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' } };

        const view = signIn();
        const alert = () => view.queryByRole('group', { name: 'Couldn’t sign you in.' });

        await view.findByText('Couldn’t sign you in.');
        await waitFor(() => expect(view.getByRole('button', { name: 'Sign In' }).getAttribute('aria-busy')).toBeNull());

        const first = alert();
        let wasGone = false;
        const observer = new MutationObserver(() => {
            wasGone ||= alert() === null;
        });

        observer.observe(view.container, { childList: true, subtree: true });
        fireEvent.change(view.container.querySelector('#password') as HTMLInputElement, { target: { value: 'another wrong password' } });
        fireEvent.submit(view.getByRole('button', { name: 'Sign In' }).closest('form') as HTMLFormElement);

        await waitFor(() => expect(alert() !== null && alert() !== first).toBe(true));
        observer.disconnect();
        expect(wasGone).toBe(false);
        await waitFor(() => expect(document.activeElement === alert()).toBe(true));
    });

    test('too many tries: it says how long to wait', async () => {
        authServer.answer = { data: null, error: { status: 429 }, wait: 8 };

        const view = signIn();

        expect(await view.findByText('That’s a lot of tries in a row. Try again in 8 seconds.')).toBeTruthy();
    });

    describe('with an email that isn’t confirmed', () => {
        beforeEach(() => {
            authServer.answer = { data: null, error: { status: 403, code: 'EMAIL_NOT_VERIFIED' } };
        });

        test('a code is sent to it, and the code step comes next', async () => {
            const view = signIn();

            fireEvent.click(await view.findByRole('button', { name: 'Send a Code' }));
            await waitFor(() => expect(navigations).toEqual(['/verify-email']));
            expect(codeSending.askedFor).toEqual(['reader@example.test']);
            expect(readPendingEmail()).toBe('reader@example.test');
        });

        test('a code that can’t be sent says why, and nobody is led on to wait for it', async () => {
            codeSending.failure = { status: 500 };

            const view = signIn();

            fireEvent.click(await view.findByRole('button', { name: 'Send a Code' }));
            expect(await view.findByText('That’s a hiccup on our side. Try again in a moment.')).toBeTruthy();
            expect(navigations).toEqual([]);
        });
    });
});
