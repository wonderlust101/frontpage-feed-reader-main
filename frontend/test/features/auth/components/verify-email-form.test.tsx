// The code step: where it leads (to the welcome after a sign-up, back to Settings when it was opened there, else to the front
// page), and where "Use a Different Email" goes: a signed-in reader changes their account's email in Settings.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { use } from 'react';
import { AuthGuestLink, AuthHeading, AuthStepProvider, AuthSwitchLink } from '../../../../src/features/auth/components/auth-step-frame';
import { readPendingEmail, readSignInEmail, rememberPendingEmail } from '../../../../src/features/auth/email-storage';
import { VERIFY_EMAIL_HEADINGS } from '../../../../src/features/auth/headings';
import { FrameLinksContext } from '../../../../src/features/auth/hooks/use-auth-step';
import { CHANGE_EMAIL_HREF } from '../../../../src/lib/routes';
import { authChanges, authServer, authSession, codeSending } from '../../../helpers/auth-client';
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
    localStorage.clear();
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

// Signed out, the client says it is asking again each time the reader comes back to the tab, from the inbox say.
describe('a look at another tab', () => {
    const form = () => <AuthStepProvider><VerifyEmailForm /></AuthStepProvider>;

    test.each([
        ['the address typed', () => sessionStorage.clear(), 'Email', 'sam@example.com'],
        ['half a code', () => {}, 'Code', '123'],
    ])('keeps %s', (_what, prepare, label, typed) => {
        prepare();
        authSession.isPending = true;

        const { rerender } = render(form());

        expect(screen.queryByLabelText(label)).toBeNull();

        authSession.isPending = false;
        rerender(form());

        const field = screen.getByLabelText<HTMLInputElement>(label);

        fireEvent.change(field, { target: { value: typed } });
        authSession.isPending = true;
        rerender(form());
        authSession.isPending = false;
        rerender(form());

        expect(screen.getByLabelText<HTMLInputElement>(label)).toBe(field);
        expect(field.value).toBe(typed);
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
        expect(codeSending.askedFor).toEqual(['ada@example.com']);
        expect(readPendingEmail()).toBe('ada@example.com');
    });

    test('a code that can’t be sent: it says why, and stays where it can be asked for again', async () => {
        authSession.answer = { data: { user: { email: 'ada@example.com' } }, error: null };
        codeSending.failure = { status: 429, retryAfterSeconds: 40 };
        open();
        fireEvent.click(screen.getByRole('button', { name: 'Send Code' }));

        expect(await screen.findByText('Couldn’t send a code.')).toBeTruthy();
        expect(screen.getByText(/Try again in 40 seconds\./)).toBeTruthy();
        expect(screen.queryByLabelText('Code')).toBeNull();
        expect(readPendingEmail()).toBeNull();

        codeSending.failure = null;
        fireEvent.click(screen.getByRole('button', { name: 'Send Code' }));
        expect(await screen.findByLabelText('Code')).toBeTruthy();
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

    test.each([
        ['/verify-email?from=sign-up', true],
        ['/verify-email?from=settings', false],
        ['/verify-email', false],
    ])('%s: “Account created.” only right after a sign-up (%p)', async (address, isNew) => {
        const view = openAt(address);

        await view.findByLabelText('Code');
        expect(view.queryByText('Account created.') !== null).toBe(isNew);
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

// Confirming empties what this tab remembers and signs the reader in, and the session is read again before the next page loads.
describe('from the right code until the next page shows', () => {
    const page = () => (
        <AuthStepProvider>
            <AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />
            <VerifyEmailForm />
        </AuthStepProvider>
    );
    const shown = () => [
        screen.getByRole('heading', { level: 1 }).textContent,
        screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent,
        screen.queryByLabelText('Code') !== null,
        screen.queryByText('One last step: enter the code we emailed you.') !== null,
        screen.queryByRole('button', { name: 'Send Code' }) !== null,
    ];

    test.each([
        ['typed', false],
        ['pasted', true],
    ])('a %s code: the code step stays as it was, and a later visit asks to send a new one', async (_how, isPasted) => {
        window.history.replaceState(null, '', '/verify-email?from=sign-up');
        authSession.answer = { data: { user: { email: 'ada@example.com', emailVerified: false } }, error: null };

        const view = render(page());
        const before = shown();

        expect(before.slice(2)).toEqual([true, true, false]);

        await act(async () => void fireEvent.input(screen.getByLabelText('Code'), { target: { value: '123456' }, inputType: isPasted ? 'insertFromPaste' : 'insertText' }));

        if (!isPasted)
            await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Confirm Email' })));

        await waitFor(() => expect(fullLoads).toEqual(['/welcome']));

        authSession.answer = { data: { user: { email: 'ada@example.com', emailVerified: true } }, error: null };
        view.rerender(page());

        expect(shown()).toEqual(before);
        expect(screen.getByRole('button', { name: 'Checking…' }).getAttribute('aria-busy')).toBe('true');
        expect(readPendingEmail()).toBeNull();
    });
});

describe('confirming in a browser that didn’t sign up', () => {
    const passwordField = () => screen.getByLabelText<HTMLInputElement>('Password');

    // Signed out, from the link in the code email; the server ends the first browser's access and asks for a password.
    async function confirmElsewhere() {
        sessionStorage.clear();
        window.history.replaceState(null, '', '/verify-email#email=ada@example.com');
        authServer.answer = { data: { status: true, passwordToken: 't0ken' }, error: null };
        render(
            <AuthStepProvider>
                <AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />
                <VerifyEmailForm />
                <AuthSwitchLink target={{ prompt: 'Already confirmed?', label: 'Sign In', href: '/sign-in' }} />
                <AuthGuestLink show />
            </AuthStepProvider>,
        );
        await act(async () => void fireEvent.input(screen.getByLabelText('Code'), { target: { value: '123456' } }));
        await screen.findByRole('heading', { name: 'Choose Your Password' });
        authChanges.length = 0;
    }

    async function save(password: string) {
        fireEvent.input(passwordField(), { target: { value: password } });
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Save and Start Reading' })));
    }

    test('asks for a password first, says why, and lands in the field', async () => {
        await confirmElsewhere();

        expect(fullLoads).toEqual([]);
        expect(screen.getByText(/started in another browser, so we signed that one out/)).toBeTruthy();
        await waitFor(() => expect(document.activeElement === passwordField()).toBe(true));
        expect(document.getElementById(passwordField().getAttribute('aria-describedby')!.split(' ')[0]!)?.textContent).toContain('Your email’s confirmed.');
    });

    // Without a password the account opens nowhere else, and "Sign In" would have none to sign in with.
    test('offers no way around it, also once the session is known', async () => {
        await confirmElsewhere();
        authSession.answer = { data: { user: { email: 'ada@example.com', emailVerified: true } }, error: null };
        fireEvent.input(passwordField(), { target: { value: 'a' } });

        expect(screen.queryAllByRole('link').length).toBe(0);
    });

    test('saves it, signs in and goes on to the front page', async () => {
        await confirmElsewhere();
        await save('a password of my own');

        await waitFor(() => expect(fullLoads).toEqual(['/all']));
        expect(authChanges).toEqual([
            { route: 'resetPassword', body: { newPassword: 'a password of my own', token: 't0ken' } },
            { route: 'signIn', body: { email: 'ada@example.com', password: 'a password of my own' } },
        ]);
    });

    test('a short one is refused before it is sent', async () => {
        await confirmElsewhere();
        await save('short');

        await waitFor(() => expect(document.getElementById('password-error')?.textContent).toBe('Use at least 8 characters.'));
        expect(authChanges).toEqual([]);
    });

    test('when saving fails, it says so and can be tried again', async () => {
        await confirmElsewhere();
        authServer.answer = { data: null, error: { status: 500 } };
        await save('a password of my own');

        expect(await screen.findByText('Couldn’t save your password.')).toBeTruthy();
        expect(fullLoads).toEqual([]);

        authServer.answer = { data: { status: true }, error: null };
        await save('a password of my own');
        await waitFor(() => expect(fullLoads).toEqual(['/all']));
    });

    test('saved, but signing in fails: the sign-in page takes over, with the address filled in', async () => {
        await confirmElsewhere();

        let calls = 0;

        authServer.answer = async () => (++calls === 1 ? { data: { status: true }, error: null } : { data: null, error: { status: 429 } });
        await save('a password of my own');

        await waitFor(() => expect(fullLoads).toEqual(['/sign-in?reset=1']));
        expect(readSignInEmail()).toBe('ada@example.com');
    });
});

describe('what the page says about the code', () => {
    beforeEach(() => sessionStorage.clear());

    const said = () => screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent;

    async function askFor(email: string) {
        render(
            <AuthStepProvider>
                <AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />
                <VerifyEmailForm />
            </AuthStepProvider>,
        );

        if (email)
            fireEvent.input(screen.getByLabelText('Email'), { target: { value: email } });

        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send Code' })));
        await screen.findByLabelText('Code');
    }

    // The server sends none to an unknown or a confirmed address, and can't say which it was.
    test('to an address typed signed out, only what is true either way', async () => {
        await askFor('typed@example.com');
        expect(said()).toBe('If typed@example.com still needs confirming, a 6-digit code is on its way. It expires in 10 minutes.');
    });

    test('to a signed-in reader whose email was confirmed meanwhile, the same', async () => {
        authSession.answer = { data: { user: { email: 'ada@example.com', emailVerified: true } }, error: null };
        await askFor('');
        expect(said()).toContain('If ada@example.com still needs confirming');
    });
});
