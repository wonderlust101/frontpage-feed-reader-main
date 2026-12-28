// Where "Use a Different Email" on the code step goes: a signed-in reader changes their account's email in Settings.

import { withDom } from '../../../helpers/dom';
import { authSession } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { readPendingEmail, rememberPendingEmail } from '../../../../src/features/auth/email-storage';
import { CHANGE_EMAIL_HREF } from '../../../../src/lib/routes';

const { VerifyEmailForm } = await import('../../../../src/features/auth/components/verify-email-form');

withDom();

beforeEach(() => {
    trackNavigations();
    rememberPendingEmail('ada@example.com');
});

afterEach(() => {
    authSession.answer = { data: null, error: null };
    sessionStorage.clear();
});

function useDifferentEmail() {
    render(
        <AuthStepProvider>
            <VerifyEmailForm />
        </AuthStepProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use a Different Email' }));
}

describe('Use a Different Email', () => {
    test('signed in, it loads Settings with the change-email form open, and forgets the code it leaves behind', () => {
        authSession.answer = { data: { user: { email: 'ada@example.com' } }, error: null };
        useDifferentEmail();

        expect(fullLoads).toEqual([CHANGE_EMAIL_HREF]);
        expect(readPendingEmail()).toBeNull();
    });

    test('signed out, it asks for an address here', () => {
        useDifferentEmail();

        expect(screen.getByRole('button', { name: 'Send Code' })).toBeTruthy();
        expect(fullLoads).toEqual([]);
    });
});
