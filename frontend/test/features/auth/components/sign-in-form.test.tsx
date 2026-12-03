// Signing in lands on `next` with a full page load, so nothing Next kept while signed out (a cached redirect back to
// /sign-in, the last reader's hidden pages) survives; a refused sign-in stays on the form.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { fullLoads, navigations, trackNavigations } from '../../../helpers/navigation';

// What the auth server answers the next sign-in; the client itself is stubbed, so nothing reaches a network.
let answer: { data: unknown; error: { status: number; code?: string } | null } = { data: null, error: null };

mock.module('../../../../src/features/auth/auth-client', () => ({
    authClient: { signIn: { email: async () => answer }, signOut: async () => answer },
    sendVerificationCode: async () => ({ data: null, failure: null }),
}));

const { SignInForm } = await import('../../../../src/features/auth/components/sign-in-form');

withDom();

beforeEach(() => {
    trackNavigations();
});

function signIn() {
    const view = render(<SignInForm next="/user/c/design" arrival={null} />);

    fireEvent.change(view.getByLabelText('Email'), { target: { value: 'reader@example.test' } });
    fireEvent.change(view.container.querySelector('#password') as HTMLInputElement, { target: { value: 'correct horse battery staple 42' } });
    fireEvent.submit(view.getByRole('button', { name: 'Sign in' }).closest('form') as HTMLFormElement);

    return view;
}

describe('SignInForm', () => {
    test('signing in loads next in full', async () => {
        answer = { data: { user: {} }, error: null };

        signIn();

        await waitFor(() => expect(fullLoads).toEqual(['/user/c/design']));
    });

    test('a refused sign-in stays on the form and says why', async () => {
        answer = { data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' } };

        const view = signIn();

        expect(await view.findByText("Couldn't sign you in.")).toBeTruthy();
        expect(navigations).toEqual([]);
    });
});
