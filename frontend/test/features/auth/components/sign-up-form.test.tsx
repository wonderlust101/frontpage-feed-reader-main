// Creating an account goes on to the code step, which is told that it follows a sign-up.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Activity } from 'react';
import { readPendingEmail, readSignInEmail, rememberPendingEmail } from '../../../../src/features/auth/email-storage';
import { authChanges, authServer } from '../../../helpers/auth-client';
import { navigations, trackNavigations } from '../../../helpers/navigation';

const { SignUpForm } = await import('../../../../src/features/auth/components/sign-up-form');

withDom();

beforeEach(() => {
    trackNavigations();
});

afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
});

// Next hides a page that was left, and shows it again on Back.
const page = (mode: 'visible' | 'hidden' = 'visible') => <Activity mode={mode}><SignUpForm /></Activity>;

function signUp() {
    const view = render(page());

    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Sam' } });
    fireEvent.change(view.getByLabelText('Email'), { target: { value: 'sam@example.test' } });
    fireEvent.change(view.container.querySelector('#password') as HTMLInputElement, { target: { value: 'correct horse battery staple 42' } });
    fireEvent.submit(view.getByRole('button', { name: 'Create Account' }).closest('form') as HTMLFormElement);

    return view;
}

test('a new account goes to the code step, which leads on to the welcome', async () => {
    authServer.answer = { data: { user: {} }, error: null };

    signUp();

    await waitFor(() => expect(navigations).toEqual(['/verify-email?from=sign-up']));
    expect(authChanges).toEqual([{ route: 'signUp', body: { name: 'Sam', email: 'sam@example.test', password: 'correct horse battery staple 42' } }]);
    expect(readPendingEmail()).toBe('sam@example.test');
});

test('the button stays busy until the next page shows: a second press sends nothing', async () => {
    authServer.answer = { data: { user: {} }, error: null };

    const view = signUp();

    await waitFor(() => expect(navigations).toHaveLength(1));

    const button = view.getByRole('button', { name: 'Creating Your Account…' });

    await act(async () => void fireEvent.click(button));
    expect(authChanges).toHaveLength(1);
});

test('back from the code page, the form is empty and ready: no password is left in it', async () => {
    authServer.answer = { data: { user: {} }, error: null };

    const view = signUp();

    await waitFor(() => expect(navigations).toHaveLength(1));
    view.rerender(page('hidden'));
    view.rerender(page());

    expect(['Name', 'Email'].map((label) => (view.getByLabelText(label) as HTMLInputElement).value)).toEqual(['', '']);
    expect((view.container.querySelector('#password') as HTMLInputElement).value).toBe('');
    expect(view.getByRole('button', { name: 'Create Account' }).getAttribute('aria-busy')).toBeNull();
});

test('made after the reader has left the page: the form is empty and ready when they come back', async () => {
    const answered = Promise.withResolvers<void>();

    authServer.answer = () => answered.promise.then(() => ({ data: { user: {} }, error: null }));

    const view = signUp();

    await waitFor(() => expect(authChanges).toHaveLength(1));
    view.rerender(page('hidden'));
    await act(async () => answered.resolve());
    await waitFor(() => expect(navigations).toHaveLength(1));
    view.rerender(page());

    expect((view.container.querySelector('#password') as HTMLInputElement).value).toBe('');
    expect(view.getByRole('button', { name: 'Create Account' }).getAttribute('aria-busy')).toBeNull();
});

test('a form left half typed is as it was', async () => {
    const view = render(page());

    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Sam' } });
    view.rerender(page('hidden'));
    view.rerender(page());

    expect((view.getByLabelText('Name') as HTMLInputElement).value).toBe('Sam');
});

test('a new account whose code was held back goes on too, but the page isn’t told that one is on its way', async () => {
    rememberPendingEmail('an-earlier-one@example.test');
    authServer.answer = { data: { user: {}, isCodeSent: false }, error: null };

    signUp();

    await waitFor(() => expect(navigations).toEqual(['/verify-email?from=sign-up']));
    expect(readPendingEmail()).toBeNull();
});

test('an email that is taken leaves the password as typed: it wasn’t the mistake', async () => {
    authServer.answer = { data: null, error: { status: 422, code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' } };

    const view = signUp();

    await view.findByText('Couldn’t create your account.');
    expect((view.container.querySelector('#password') as HTMLInputElement).value).toBe('correct horse battery staple 42');
});

test.each(['Sign In', 'Reset Password'])('an email that is taken: no code step, but %s, with the address carried over', async (way) => {
    authServer.answer = { data: null, error: { status: 422, code: 'USER_ALREADY_EXISTS' } };

    const view = signUp();
    const link = await view.findByRole('link', { name: way });

    expect(navigations).toEqual([]);
    expect(link.getAttribute('href')).toBe(way === 'Sign In' ? '/sign-in' : '/forgot-password');
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(readSignInEmail()).toBe('sam@example.test');
});

test('a failure on the server says so, and offers no way in to an account that may not exist', async () => {
    authServer.answer = { data: null, error: { status: 500 } };

    const view = signUp();

    expect(await view.findByText('That’s a hiccup on our side. Try again in a moment.')).toBeTruthy();
    expect(view.queryByRole('link', { name: 'Sign In' })).toBeNull();
    expect(navigations).toEqual([]);
    expect(readPendingEmail()).toBeNull();
});
