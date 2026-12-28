// Where "Use a Different Email" on the code step goes: a signed-in reader changes their account's email in Settings.

import { withDom } from '../../../helpers/dom';
import { authSession } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { AuthHeading, AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { readPendingEmail, rememberPendingEmail } from '../../../../src/features/auth/email-storage';
import { VERIFY_EMAIL_HEADINGS } from '../../../../src/features/auth/headings';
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

describe('without a code on its way', () => {
    beforeEach(() => sessionStorage.clear());

    const fields = () => screen.queryAllByRole('textbox').length;
    const heading = () => screen.getByRole('heading', { level: 1 }).parentElement?.textContent;

    function open() {
        render(
            <AuthStepProvider>
                <div>
                    <AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />
                </div>
                <VerifyEmailForm />
            </AuthStepProvider>,
        );
    }

    // Any other address has no account, so the page would say a code was sent and none would be.
    test('signed in, the account’s address is shown, not asked for, and the code goes there', async () => {
        authSession.answer = { data: { user: { email: 'ada@example.com' } }, error: null };
        open();

        expect(heading()).toBe('Confirm Your EmailWe’ll send a 6-digit code to ada@example.com.');
        expect(fields()).toBe(0);

        fireEvent.click(screen.getByRole('button', { name: 'Send Code' }));

        expect(await screen.findByLabelText('Code')).toBeTruthy();
        expect(heading()).toContain('We sent a 6-digit code to ada@example.com.');
        expect(readPendingEmail()).toBe('ada@example.com');
    });

    test('signed in, "Use a Different Email" opens the form in Settings', () => {
        authSession.answer = { data: { user: { email: 'ada@example.com' } }, error: null };
        open();
        fireEvent.click(screen.getByRole('button', { name: 'Use a Different Email' }));

        expect(fullLoads).toEqual([CHANGE_EMAIL_HREF]);
    });

    test('signed out, it asks where the code should go', () => {
        open();

        expect(heading()).toContain('Where Should the Code Go?');
        expect(fields()).toBe(1);
        expect(screen.queryByRole('button', { name: 'Use a Different Email' }) === null).toBe(true);
    });
});
