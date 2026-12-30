// Signing in lands on `next` with a full page load, so nothing Next kept while signed out (a cached redirect back to
// /sign-in, the last reader's hidden pages) survives; a refused sign-in stays on the form.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { authServer } from '../../../helpers/auth-client';
import { fullLoads, navigations, trackNavigations } from '../../../helpers/navigation';

const { SignInForm } = await import('../../../../src/features/auth/components/sign-in-form');

withDom();

beforeEach(() => {
    trackNavigations();
});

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
        expect(view.getByRole('button', { name: /Signing In/ })).toHaveProperty('disabled', true);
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
        await waitFor(() => expect(view.getByRole('button', { name: 'Sign In' })).toHaveProperty('disabled', false));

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
        expect(document.activeElement === alert()).toBe(true);
    });
});
