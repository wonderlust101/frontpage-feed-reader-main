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

test('a new account goes to the code step, which leads on to the welcome', async () => {
    authServer.answer = { data: { user: {} }, error: null };

    const view = render(<SignUpForm />);

    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Sam' } });
    fireEvent.change(view.getByLabelText('Email'), { target: { value: 'sam@example.test' } });
    fireEvent.change(view.container.querySelector('#password') as HTMLInputElement, { target: { value: 'correct horse battery staple 42' } });
    fireEvent.submit(view.getByRole('button', { name: 'Create Account' }).closest('form') as HTMLFormElement);

    await waitFor(() => expect(navigations).toEqual(['/verify-email?from=sign-up']));
});
