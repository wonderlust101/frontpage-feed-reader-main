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
});
