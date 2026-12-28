// The code step: where it leads (to the welcome after a sign-up, back to Settings when it was opened there, else to the front
// page), and where "Use a Different Email" goes: a signed-in reader changes their account's email in Settings.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { use } from 'react';
import { AuthHeading, AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { readPendingEmail, rememberPendingEmail } from '../../../../src/features/auth/email-storage';
import { VERIFY_EMAIL_HEADINGS } from '../../../../src/features/auth/headings';
import { FrameLinksContext } from '../../../../src/features/auth/hooks/use-auth-step';
import { CHANGE_EMAIL_HREF } from '../../../../src/lib/routes';
import { authServer, authSession } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';

const { VerifyEmailForm } = await import('../../../../src/features/auth/components/verify-email-form');

withDom();

beforeEach(() => {
    trackNavigations();
    rememberPendingEmail('ada@example.com');
    authServer.answer = { data: {}, error: null };
});

afterEach(() => {
    authSession.answer = { data: null, error: null };
    window.history.replaceState(null, '', '/');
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

function SwitchLink() {
    const link = use(FrameLinksContext)?.switchLink;

    return link && <a href={link.href} onClick={link.onClick}>{link.label}</a>;
}

function openAt(address: string) {
    window.history.replaceState(null, '', `${address}#email=sam@example.test`);

    return render(
        <AuthStepProvider>
            <SwitchLink />
            <VerifyEmailForm />
        </AuthStepProvider>,
    );
}

describe('where the code step leads', () => {
    beforeEach(() => {
        authSession.answer = { data: { user: { email: 'sam@example.test' } }, error: null };
    });

    test.each([
        ['after a sign-up', '/verify-email?from=sign-up', 'Do This Later', '/welcome'],
        ['opened from Settings', '/verify-email?from=settings', 'Back to Account', '/settings/account'],
        ['opened from the code email, or the reminder', '/verify-email', 'Do This Later', '/all'],
    ])('%s, the code and the link lead to the same place', async (_when, address, label, place) => {
        const view = openAt(address);

        expect((await view.findByRole('link', { name: label })).getAttribute('href')).toBe(place);

        // The whole code at once, as a paste: it is sent by itself.
        await act(async () => void fireEvent.input(view.getByLabelText('Code'), { target: { value: '123456' } }));

        await waitFor(() => expect(fullLoads).toEqual([place]));
    });

    // Next may hold a page it fetched ahead while the reader was a guest, shell and all.
    test('Do This Later leaves with a full page load', async () => {
        const view = openAt('/verify-email?from=sign-up');
        const link = await view.findByRole('link', { name: 'Do This Later' });

        expect(fireEvent.click(link)).toBe(false);
        expect(fullLoads).toEqual(['/welcome']);
    });

    test('a press that opens a new tab is left to the browser', async () => {
        const view = openAt('/verify-email?from=sign-up');

        expect(fireEvent.click(await view.findByRole('link', { name: 'Do This Later' }), { ctrlKey: true })).toBe(true);
        expect(fullLoads).toEqual([]);
    });
});
