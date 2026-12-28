// What a screen reader hears of an error on the auth pages. The focus moving to a field reads its error out; when the field
// has the focus already (Enter was pressed in it), the frame says it instead, once.

import { withDom } from '../../../helpers/dom';
import '../../../helpers/auth-client';
import '../../../helpers/navigation';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import type { ReactElement } from 'react';
import { AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';

const { SignInForm } = await import('../../../../src/features/auth/components/sign-in-form');
const { SignUpForm } = await import('../../../../src/features/auth/components/sign-up-form');
const { ForgotPasswordForm } = await import('../../../../src/features/auth/components/forgot-password-form');
const { ResetPasswordForm } = await import('../../../../src/features/auth/components/reset-password-form');
const { VerifyEmailForm } = await import('../../../../src/features/auth/components/verify-email-form');

withDom();

afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
});

const said = () => screen.getByRole('status').textContent;
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

function show(form: ReactElement) {
    render(<AuthStepProvider>{form}</AuthStepProvider>);
}

const FORMS: [string, ReactElement, string, string][] = [
    ['sign-in', <SignInForm key="1" next="/all" arrival={null} />, 'Email', 'Enter your email address.'],
    ['sign-up', <SignUpForm key="2" />, 'Name', 'Enter your name.'],
    ['forgot password', <ForgotPasswordForm key="3" />, 'Email', 'Enter your email address.'],
    ['reset password', <ResetPasswordForm key="4" token="t" />, 'New password', 'Use at least 8 characters.'],
    ['verify email', <VerifyEmailForm key="5" />, 'Email', 'Enter your email address.'],
];

describe.each(FORMS)('%s', (_, form, label, message) => {
    test('Enter in the empty field says its error, and says it again the next time', async () => {
        show(form);
        expect(said()).toBe('');

        field(label).focus();
        fireEvent.submit(field(label).form!);
        await waitFor(() => expect(said()?.trim()).toBe(message));

        const first = said();

        fireEvent.submit(field(label).form!);
        await waitFor(() => expect(said()?.trim() === message && said() !== first).toBe(true));
    });

    test('with the button, the focus moves to the field and reads it: nothing is said twice', async () => {
        show(form);
        field(label).blur();
        fireEvent.submit(field(label).form!);

        await waitFor(() => expect(document.activeElement === field(label)).toBe(true));
        expect(field(label).getAttribute('aria-invalid')).toBe('true');
        expect(said()).toBe('');
    });
});

test('an error further down moves the focus there, so it isn’t said', async () => {
    show(<SignInForm next="/all" arrival={null} />);
    fireEvent.change(field('Email'), { target: { value: 'ada@example.com' } });
    field('Email').focus();
    fireEvent.submit(field('Email').form!);

    await waitFor(() => expect(document.activeElement === field('Password')).toBe(true));
    expect(said()).toBe('');
});
