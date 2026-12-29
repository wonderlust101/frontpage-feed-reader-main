// Creating an account goes on to the code step, which is told that it follows a sign-up.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, expect, test } from 'bun:test';
import { authServer } from '../../../helpers/auth-client';
import { navigations, trackNavigations } from '../../../helpers/navigation';

const { SignUpForm } = await import('../../../../src/features/auth/components/sign-up-form');

withDom();

beforeEach(() => {
    trackNavigations();
});

function signUp() {
    const view = render(<SignUpForm />);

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
});

test('an email that is taken leaves the password as typed: it wasn’t the mistake', async () => {
    authServer.answer = { data: null, error: { status: 422, code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' } };

    const view = signUp();

    await view.findByText('Couldn’t create your account.');
    expect((view.container.querySelector('#password') as HTMLInputElement).value).toBe('correct horse battery staple 42');
});
