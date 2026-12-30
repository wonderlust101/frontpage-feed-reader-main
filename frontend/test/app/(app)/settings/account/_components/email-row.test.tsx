// The email row: the address and whether it is verified, the form that changes it, and what a visit opens on.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer } from '../../../../../helpers/auth-client';
import { ADA, renderAccountPage, row, THIS_DEVICE } from '../../../../../helpers/account-page';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { search, trackNavigations } from '../../../../../helpers/navigation';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { EMAIL_CHANGE_COOKIE, forgetEmailChange, readEmailChange, rememberEmailChange, takeEmailChange } from '../../../../../../src/features/auth/email-storage';
import { readBrowserCookie } from '../../../../../../src/lib/browser-cookie';

withDom();

const NOT_VERIFIED = { ...ADA, emailVerified: false };

const OK = { data: {}, error: null };

const refused = (status: number, code: string) => ({ data: null, error: { status, code } });

const MINUTE_MS = 60 * 1000;

const realNow = Date.now;

let api: ApiStub;

beforeEach(() => {
    // The devices row reads its list again when the page is come back to.
    api = stubApi();
    api.answer('GET', '/api/devices', { body: { devices: [THIS_DEVICE] } });

    trackNavigations();
    authServer.answer = OK;
    authChanges.length = 0;
});

// What it remembers would open the row in the next test, another file's too.
afterEach(() => {
    api.restore();
    forgetEmailChange();
    sessionStorage.clear();
    Date.now = realNow;
});

const emailRow = () => within(row('Email'));
const openButton = () => emailRow().getByRole('button', { name: 'Change Email' });
const isClosed = () => document.querySelector('.email-steps') === null;
const newEmail = () => screen.getByLabelText<HTMLInputElement>('New email');
const password = () => screen.getByLabelText<HTMLInputElement>('Current password');
const code = () => screen.getByLabelText<HTMLInputElement>('Code');
const hasFocus = (element: HTMLElement) => document.activeElement === element;

function sendCode() {
    fireEvent.click(openButton());
    fireEvent.change(newEmail(), { target: { value: 'new@example.com' } });
    fireEvent.change(password(), { target: { value: 'my password' } });
    fireEvent.submit(newEmail().form!);
}

const pasteCode = () => fireEvent.input(code(), { target: { value: '123456' }, inputType: 'insertFromPaste' });

// The next answer waits until the test gives it.
function holdAnswer() {
    const { promise, resolve } = Promise.withResolvers<{ data: unknown; error: { status: number; code: string } | null }>();

    authServer.answer = () => promise;

    return resolve;
}

function comeWith(query: string) {
    history.replaceState(null, '', `/settings/account?${query}`);
    search.params = new URLSearchParams(query);
}

describe('closed', () => {
    test('a verified email says so, and can only be changed', () => {
        renderAccountPage();

        expect(row('Email').textContent).toContain('ada@example.com');
        expect(emailRow().getByText('Email confirmed').closest('p')?.querySelector('svg')).toBeTruthy();
        expect(emailRow().getAllByRole('button').map((button) => button.textContent)).toEqual(['Change Email']);
        expect(emailRow().queryByRole('link')).toBeNull();
        expect(emailRow().queryByText(/^Confirm it/)).toBeNull();
    });

    test('a long address may break before the @, never first in the middle of a word', () => {
        renderAccountPage();

        expect(row('Email').querySelector('wbr')?.nextSibling?.textContent).toBe('@example.com');
    });

    test('an unverified email says so in words with an icon, and can be verified or, next, changed', () => {
        renderAccountPage({ user: NOT_VERIFIED });

        expect(emailRow().getByText('Not confirmed').closest('p')?.querySelector('svg')).toBeTruthy();
        expect(emailRow().getByRole('link', { name: 'Confirm Email' }).getAttribute('href')).toBe('/verify-email?from=settings');
        expect(emailRow().queryByText('Email confirmed')).toBeNull();
        expect(emailRow().getByText('Confirm it so we can reach you, like when you forget your password.')).toBeTruthy();
        // In the order Tab follows.
        expect([...row('Email').querySelectorAll('.ledger-pair > :is(a, button)')].map((element) => element.textContent)).toEqual(['Confirm Email', 'Change Email']);
    });
});

describe('opening and closing', () => {
    test('opening it closes the row that was open, and New email gets the focus', () => {
        renderAccountPage();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
        fireEvent.click(openButton());

        expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
        expect(hasFocus(newEmail())).toBe(true);
    });

    test.each([
        ['Cancel', () => fireEvent.click(emailRow().getByRole('button', { name: 'Cancel' }))],
        ['Escape', () => fireEvent.keyDown(password(), { key: 'Escape' })],
    ])('%s takes what was typed off the page and returns the focus to the row’s button', (_, close) => {
        renderAccountPage();
        fireEvent.click(openButton());
        fireEvent.change(password(), { target: { value: 'my password' } });
        close();

        expect(isClosed()).toBe(true);
        expect(hasFocus(openButton())).toBe(true);

        fireEvent.click(openButton());
        expect(password().value).toBe('');
    });

    test('it waits while another row saves, and the others wait for it', async () => {
        renderAccountPage();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));

        const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
        const saveName = holdAnswer();

        fireEvent.change(name, { target: { value: 'Ada King' } });
        fireEvent.submit(name.form!);
        await waitFor(() => expect(openButton().getAttribute('aria-disabled')).toBe('true'));
        fireEvent.click(openButton());
        expect(isClosed()).toBe(true);

        saveName(OK);
        await waitFor(() => expect(openButton().getAttribute('aria-disabled')).toBeNull());
        holdAnswer();
        sendCode();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Change Password' }).getAttribute('aria-disabled')).toBe('true'));
    });
});

describe('closed for another row', () => {
    const editName = () => fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));

    test('the address typed is still there when it is opened again, the password isn’t; Cancel forgets both', () => {
        renderAccountPage();
        fireEvent.click(openButton());
        fireEvent.change(newEmail(), { target: { value: 'New@example.com' } });
        fireEvent.change(password(), { target: { value: 'my password' } });
        editName();
        expect(isClosed()).toBe(true);

        fireEvent.click(openButton());
        expect(newEmail().value).toBe('New@example.com');
        expect(password().value).toBe('');

        fireEvent.click(emailRow().getByRole('button', { name: 'Cancel' }));
        fireEvent.click(openButton());
        expect(newEmail().value).toBe('');
    });

    test.each([
        ['another row', editName],
        ['Escape', () => fireEvent.keyDown(code(), { key: 'Escape' })],
    ])('on step 2, by %s: the row says where the code went, until the change is cancelled', async (_, close) => {
        renderAccountPage({ user: NOT_VERIFIED });
        expect(emailRow().queryByText(/^Code sent/)).toBeNull();

        sendCode();
        await screen.findByLabelText('Code');
        close();

        expect(emailRow().getByText('Code sent to new@example.com')).toBeTruthy();
        expect(emailRow().getByText('Not confirmed')).toBeTruthy();

        fireEvent.click(openButton());
        expect(hasFocus(code())).toBe(true);
        fireEvent.click(emailRow().getAllByRole('button', { name: 'Cancel' }).at(-1)!);
        expect(emailRow().queryByText(/^Code sent/)).toBeNull();
    });

    test('a finished change leaves nothing of it behind', async () => {
        renderAccountPage();
        sendCode();
        await screen.findByLabelText('Code');
        pasteCode();
        await screen.findByText('Changed just now');
        expect(emailRow().queryByText(/^Code sent/)).toBeNull();

        fireEvent.click(openButton());
        expect(newEmail().value).toBe('');
    });
});

describe('changed', () => {
    async function changeIt(user = ADA) {
        const page = renderAccountPage({ user });

        sendCode();
        await screen.findByLabelText('Code');
        pasteCode();
        await screen.findByText('Changed just now');

        return page;
    }

    test('the row shows the new address and says so, aloud too, with the focus on its button', async () => {
        const { said } = await changeIt(NOT_VERIFIED);

        expect(row('Email').textContent).toContain('new@example.com');
        // The code proved the new address: nothing is left to verify.
        expect(emailRow().getAllByRole('button').map((button) => button.textContent)).toEqual(['Change Email']);
        expect(emailRow().queryByRole('link')).toBeNull();
        expect(emailRow().queryByText('Email confirmed')).toBeNull();
        expect(hasFocus(openButton())).toBe(true);
        expect(said).toEqual(['Email changed to new@example.com.']);
    });

    test('opening the row again takes "Changed just now" away', async () => {
        await changeIt();
        fireEvent.click(openButton());
        fireEvent.click(emailRow().getByRole('button', { name: 'Cancel' }));

        expect(emailRow().getByText('Email confirmed')).toBeTruthy();
        expect(emailRow().queryByText('Changed just now')).toBeNull();
    });
});

describe('open from the start', () => {
    afterEach(() => {
        search.params = new URLSearchParams();
        history.replaceState(null, '', '/all');
    });

    test('?open=email opens the form with New email focused, and the address is cleaned, so a refresh leaves it closed', () => {
        comeWith('open=email');
        renderAccountPage();

        expect(hasFocus(newEmail())).toBe(true);
        expect(window.location.pathname + window.location.search).toBe('/settings/account');
    });

    test('back from the inbox: a code on its way opens the row on it once the page has loaded, with the focus in Code', () => {
        rememberEmailChange(ADA.id, 'new@example.com');

        const { html } = renderAccountPage({ isReloaded: true });

        // Open from the first paint, so the rows below stay where they are; which step it is, only this tab knows.
        expect(html).toContain('data-step="ask"');
        expect(html).not.toContain('new@example.com');
        expect(screen.getByText('We sent a 6-digit code to new@example.com. It expires in 10 minutes.')).toBeTruthy();
        expect(hasFocus(code())).toBe(true);
    });

    test('the cookie the server goes by says whose code is waiting, not where it went, and goes with it', () => {
        // An ended cookie reads as '' here; a browser drops it.
        const cookie = () => readBrowserCookie(EMAIL_CHANGE_COOKIE) || null;

        rememberEmailChange(ADA.id, 'new@example.com');
        expect(cookie()).toBe(ADA.id);

        const putBack = takeEmailChange();

        expect(cookie()).toBeNull();
        putBack();
        expect(cookie()).toBe(ADA.id);
        forgetEmailChange();
        expect(cookie()).toBeNull();
    });

    test('a code on its way from another tab: the form is open there too, and stays, on its first step', () => {
        rememberEmailChange(ADA.id, 'new@example.com');
        sessionStorage.clear();
        renderAccountPage({ isReloaded: true });

        expect(newEmail().value).toBe('');
        expect(isClosed()).toBe(false);
    });

    // Or the rows below would jump as the page comes alive.
    test('?open=email: the server draws the form already, and the browser takes it over as it is', () => {
        comeWith('open=email');

        const { html } = renderAccountPage({ isReloaded: true });

        expect(html).toContain('id="new-email"');
        expect(hasFocus(newEmail())).toBe(true);
    });

    test('?open=email with a code on its way, which the server can’t know: step 2 takes over in the browser', () => {
        rememberEmailChange(ADA.id, 'new@example.com');
        comeWith('open=email');

        const { html } = renderAccountPage({ isReloaded: true });

        expect(html).toContain('data-step="ask"');
        expect(html).not.toContain('data-step="code"');
        expect(hasFocus(code())).toBe(true);
        expect(document.querySelector<HTMLElement>('[data-step="ask"]')!.inert).toBe(true);
        expect(window.location.search).toBe('');

        // Step 1 still knows the address, though it was never typed on this page.
        fireEvent.click(screen.getByRole('button', { name: 'Use a Different Email' }));
        expect(newEmail().value).toBe('new@example.com');
    });

    test('somebody else’s code opens nothing', () => {
        rememberEmailChange('user-2', 'new@example.com');
        renderAccountPage();

        expect(isClosed()).toBe(true);
    });

    test('it opens by itself once: closed for another row, it stays closed when that one closes', () => {
        rememberEmailChange(ADA.id, 'new@example.com');
        renderAccountPage();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
        expect(isClosed()).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
        expect(isClosed()).toBe(true);

        // The code still waits for them there.
        fireEvent.click(openButton());
        expect(hasFocus(code())).toBe(true);
    });

    test('Cancel closes it for good', () => {
        rememberEmailChange(ADA.id, 'new@example.com');
        renderAccountPage();
        fireEvent.click(emailRow().getAllByRole('button', { name: 'Cancel' }).at(-1)!);

        expect(isClosed()).toBe(true);
        expect(hasFocus(openButton())).toBe(true);
    });

    test.each([
        ['open=password', () => screen.getByLabelText('New password')],
        ['open=delete', () => screen.getByRole('button', { name: 'Delete Account' })],
    ])('?%s goes first: the email row stays closed', (query, find) => {
        rememberEmailChange(ADA.id, 'new@example.com');
        comeWith(query);
        renderAccountPage();

        expect(isClosed()).toBe(true);
        expect(find()).toBeTruthy();
    });
});

// Next keeps a left page alive, hidden: the answer comes while nobody sees it, and the next visit goes by that answer.
describe('left before the answer came', () => {
    async function leaveWhile(send: () => void, answer: Parameters<ReturnType<typeof holdAnswer>>[0]) {
        const page = renderAccountPage();
        const give = holdAnswer();

        send();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        page.leave();
        await act(async () => give(answer));

        return page;
    }

    test('the email changed: come back to a closed row with the new address, and no "just now"', async () => {
        rememberEmailChange(ADA.id, 'new@example.com');

        const page = await leaveWhile(pasteCode, OK);

        page.comeBack();

        expect(isClosed()).toBe(true);
        expect(row('Email').textContent).toContain('new@example.com');
        expect(emailRow().getByText('Email confirmed')).toBeTruthy();
    });

    test('the address was taken: a toast says so, and the row is closed', async () => {
        rememberEmailChange(ADA.id, 'new@example.com');

        const page = await leaveWhile(pasteCode, refused(400, 'EMAIL_IN_USE'));

        expect(page.toast.shown).toBe('error: Couldn’t change your email. That email’s already in use. Try another.');
        page.comeBack();

        expect(isClosed()).toBe(true);
        expect(row('Email').textContent).toContain('ada@example.com');
    });

    test('the code was sent: come back to step 2, with the focus in Code', async () => {
        const page = await leaveWhile(sendCode, OK);

        expect(readEmailChange(ADA.id)).toBe('new@example.com');
        page.comeBack();

        expect(hasFocus(code())).toBe(true);
        expect(password().value).toBe('');
    });
});

describe('come back to, or loaded again, before the answer came', () => {
    async function comeBackWhile(send: () => void) {
        const page = renderAccountPage();
        const give = holdAnswer();

        send();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        page.leave();
        page.comeBack();

        return { page, give };
    }

    test('the code is being checked: the row is closed, and shows the new address once it has changed', async () => {
        rememberEmailChange(ADA.id, 'new@example.com');

        const { give } = await comeBackWhile(pasteCode);

        expect(isClosed()).toBe(true);
        await act(async () => give(OK));

        // The cached reader tells the page a moment later.
        await waitFor(() => expect(row('Email').textContent).toContain('new@example.com'));
        expect(isClosed()).toBe(true);
    });

    test('the code was wrong: a toast says so, the row stays as it is, and its button goes on with the code', async () => {
        rememberEmailChange(ADA.id, 'new@example.com');

        const { page, give } = await comeBackWhile(pasteCode);

        await act(async () => give(refused(400, 'INVALID_OTP')));

        expect(page.toast.shown).toStartWith('error: Couldn’t change your email. That’s not the code we sent.');
        expect(isClosed()).toBe(true);

        fireEvent.click(openButton());
        expect(hasFocus(code())).toBe(true);
    });

    test('loaded again while the code is being checked, whatever became of it: the row is closed', async () => {
        rememberEmailChange(ADA.id, 'new@example.com');

        const page = renderAccountPage();

        holdAnswer();
        pasteCode();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        page.unmount();
        renderAccountPage({ isReloaded: true });

        expect(isClosed()).toBe(true);
    });

    test('the code was sent: closing another row doesn’t open this one', async () => {
        const { give } = await comeBackWhile(sendCode);

        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
        await act(async () => give(OK));
        expect(readEmailChange(ADA.id)).toBe('new@example.com');
        fireEvent.click(screen.getByRole('button', { name: 'Discard' }));

        expect(isClosed()).toBe(true);
        expect(document.activeElement?.textContent).toBe('Edit Name');
    });
});

describe('left on a code that was refused', () => {
    async function refuse(answer: ReturnType<typeof refused>) {
        rememberEmailChange(ADA.id, 'new@example.com');

        const page = renderAccountPage();

        Date.now = () => realNow() + 6 * MINUTE_MS;
        authServer.answer = answer;
        pasteCode();
        await waitFor(() => expect(code().getAttribute('aria-invalid')).toBe('true'));
        page.leave();

        return page;
    }

    test.each([
        ['expired', refused(400, 'OTP_EXPIRED')],
        ['one of too many', refused(403, 'TOO_MANY_ATTEMPTS')],
    ])('%s: it can’t work any more, so the row is closed', async (_, answer) => {
        const page = await refuse(answer);

        page.comeBack();

        expect(isClosed()).toBe(true);
    });

    test('only wrong: step 2 again, until 10 minutes after the code was sent, not after the wrong try', async () => {
        const page = await refuse(refused(400, 'INVALID_OTP'));

        // Asked for again on each return.
        api.answer('GET', '/api/devices', { body: { devices: [THIS_DEVICE] } });
        Date.now = () => realNow() + 9 * MINUTE_MS;
        page.comeBack();
        expect(hasFocus(code())).toBe(true);

        page.leave();
        Date.now = () => realNow() + 11 * MINUTE_MS;
        page.comeBack();
        expect(isClosed()).toBe(true);
    });
});

test('left with nothing on its way: the row is closed, and nothing typed is kept', async () => {
    const page = renderAccountPage();

    fireEvent.click(openButton());
    fireEvent.change(newEmail(), { target: { value: 'new@example.com' } });
    fireEvent.change(password(), { target: { value: 'my password' } });
    page.leave();
    // Not only unseen: off the page.
    await waitFor(() => expect(document.querySelectorAll('.ledger input')).toHaveLength(0));
    page.comeBack();

    expect(isClosed()).toBe(true);
    fireEvent.click(openButton());
    expect(newEmail().value + password().value).toBe('');
});

test('left on the code and come back: step 2 again, without what was typed', async () => {
    rememberEmailChange(ADA.id, 'new@example.com');

    const page = renderAccountPage();

    fireEvent.input(code(), { target: { value: '123' }, inputType: 'insertText' });
    page.leave();
    await waitFor(() => expect(document.querySelectorAll('.ledger input')).toHaveLength(0));
    page.comeBack();

    expect(code().value).toBe('');
    expect(hasFocus(code())).toBe(true);
});
