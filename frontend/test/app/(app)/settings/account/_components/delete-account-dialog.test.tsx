// The dialog that deletes the account: what is sent, that nothing closes it meanwhile, what each answer says and where it
// leaves the reader.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer, changedFrom } from '../../../../../helpers/auth-client';
import { renderAccountPage, row } from '../../../../../helpers/account-page';
import { stubApi } from '../../../../../helpers/api';
import { fullLoads, trackNavigations } from '../../../../../helpers/navigation';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readEmailChange, readPendingEmail, readSignInEmail, rememberEmailChange, rememberPendingEmail, rememberSignInEmail } from '../../../../../../src/features/auth/email-storage';
import { isVerifyDismissedInBrowser, verifyDismissedCookie } from '../../../../../../src/features/auth/verify-dismissed';
import { apiQuery } from '../../../../../../src/lib/api/browser';
import { CATEGORIES_KEY } from '../../../../../../src/lib/query/keys';

withDom();

interface Answer {
    data: unknown;
    error: { status: number; code?: string } | null;
    wait?: number;
}

const GONE: Answer = { data: { success: true }, error: null };
const BROKEN: Answer = { data: null, error: { status: 500 } };
const WRONG: Answer = { data: null, error: { status: 400, code: 'INVALID_PASSWORD' } };
const noAnswer = () => Promise.reject(new TypeError('Failed to fetch'));

const TYPED = 'analytical-engine';
const HICCUP = 'Nothing was deleted. That’s a hiccup on our side. Try again in a moment.';
const NOT_YOURS = 'That’s not your password. Try again.';
// No answer, or a proxy's 502 or 504 in its place: nobody knows.
const UNHEARD = 'We didn’t hear back, so your account may already be deleted. Try again to check.';
const SIGNED_OUT: Answer = { data: null, error: { status: 401 } };

const originalGetAnimations = HTMLElement.prototype.getAnimations;

beforeEach(() => {
    trackNavigations();
    authServer.answer = GONE;
    authChanges.length = 0;
    changedFrom.length = 0;
    // happy-dom plays no animations.
    HTMLElement.prototype.getAnimations = () => [];
});

afterEach(() => {
    HTMLElement.prototype.getAnimations = originalGetAnimations;
    delete (navigator as { onLine?: boolean }).onLine;
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = 'frontpage-verify-dismissed=; max-age=0; path=/';
});

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.delete-account')!;
const inside = () => within(dialog());
const field = () => inside().getByLabelText<HTMLInputElement>('Password');
const cancelButton = () => inside().getByRole('button', { name: 'Cancel' });
const link = () => inside().getByRole('link', { name: 'Forgot Your Password?' });
const alerts = () => inside().queryAllByRole('alert').map((alert) => alert.textContent);
const doneTitle = () => inside().findByRole('heading', { name: 'Your Account Was Deleted' });

function openDialog() {
    const page = renderAccountPage();

    fireEvent.click(within(row('Delete account')).getByRole('button', { name: 'Delete Account' }));

    return page;
}

function submit(password = TYPED) {
    fireEvent.change(field(), { target: { value: password } });
    fireEvent.submit(field().form!);
}

// Holds the answer until the test gives it.
function hold() {
    const { promise, resolve } = Promise.withResolvers<Answer>();

    authServer.answer = () => promise;

    return (answer: Answer) => act(async () => resolve(answer));
}

// What the browser holds of the reader after a reset link, a code and a dismissed reminder.
function leaveTraces() {
    rememberSignInEmail('ada@example.com');
    rememberPendingEmail('ada@example.com');
    rememberEmailChange('user-1', 'ada@new.example.com');
    document.cookie = verifyDismissedCookie('user-1');
}

// A cookie that is over still shows in happy-dom until the next millisecond, so a test waits for it to go.
const traces = () => [readSignInEmail(), readPendingEmail(), readEmailChange('user-1'), isVerifyDismissedInBrowser('user-1')];

// What a browser fires for Escape, before it closes the dialog itself. Whether it still would.
function pressEscape(): boolean {
    return fireEvent(dialog(), new Event('cancel', { cancelable: true }));
}

// A list read once the session is over, as a return to the tab does.
async function readSignedOut({ client }: ReturnType<typeof renderAccountPage>) {
    const api = stubApi();

    api.answer('GET', '/api/categories', { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });
    await client.fetchQuery({ queryKey: CATEGORIES_KEY, queryFn: () => apiQuery('/api/categories') }).catch(() => null);
    api.restore();
    expect(api.requests).toHaveLength(1);
}

const deleting = () => waitFor(() => expect(dialog().dataset.phase).toBe('deleting'));

describe('asking', () => {
    test('shows whose account it is and what goes, with Cancel focused and nothing sent', () => {
        openDialog();

        expect(dialog().open).toBe(true);
        expect(dialog().dataset.phase).toBe('asking');
        expect(inside().getByRole('heading').textContent).toBe('Delete Your Account?');
        expect(dialog().getAttribute('aria-labelledby')).toBe(inside().getByRole('heading').id);
        expect(dialog().querySelector('.delete-account-name')?.textContent).toBe('Ada Lovelaceada@example.com');
        expect(document.getElementById(dialog().getAttribute('aria-describedby')!)?.textContent).toBe(
            'We’ll delete your name, email, feeds and categories, and forget what you’ve read. You can’t undo this.',
        );
        expect(inside().getByText('Just checking it’s really you.')).toBeTruthy();
        expect(link().getAttribute('href')).toBe('/forgot-password');
        expect(document.activeElement === cancelButton()).toBe(true);
        expect(authChanges).toEqual([]);
    });

    test('holds room for the wrong-password message, which the field’s description leaves out', () => {
        openDialog();

        expect(dialog().style.getPropertyValue('--longest-error')).toBe(`"${NOT_YOURS}"`);
        expect(document.getElementById(field().getAttribute('aria-describedby')!)?.textContent).toBe('Just checking it’s really you.');
    });

    test('tells a password manager whose password it is', () => {
        openDialog();

        const username = dialog().querySelector<HTMLInputElement>('input[autocomplete="username"]');

        expect([username?.value, username?.hidden, field().autocomplete]).toEqual(['ada@example.com', true, 'current-password']);
    });

    test('an empty password is asked for under the field, in a new alert each time, and nothing is sent', async () => {
        openDialog();
        fireEvent.submit(field().form!);
        await waitFor(() => expect(alerts()).toEqual(['Enter your password.']));
        expect(document.activeElement === field()).toBe(true);

        const first = inside().getByRole('alert');

        fireEvent.submit(field().form!);
        await waitFor(() => expect(inside().getByRole('alert') === first).toBe(false));
        expect(alerts()).toEqual(['Enter your password.']);
        expect(authChanges).toEqual([]);
    });
});

describe('deleting', () => {
    test('its icon spins only while it works', async () => {
        const spinning = () => dialog().querySelectorAll('[class*="animate-spin"]').length;
        const answer = hold();

        openDialog();
        expect(spinning()).toBe(0);
        submit();
        await deleting();
        expect(spinning()).toBe(1);

        await answer(BROKEN);
        await waitFor(() => expect(spinning()).toBe(0));
    });

    test('submitted twice it is sent once, with the password and whose page it came from', async () => {
        openDialog();
        submit();
        fireEvent.submit(field().form!);
        await doneTitle();

        expect(authChanges).toEqual([{ route: 'deleteUser', body: { password: TYPED } }]);
        expect(changedFrom).toEqual(['user-1']);
    });

    test('nothing closes it, leaves it or changes the password, and it says so aloud', async () => {
        const answer = hold();

        openDialog();
        expect(dialog().getAttribute('closedby')).toBeNull();
        expect(inside().getByRole('status').textContent).toBe('');
        submit();
        await deleting();

        expect(dialog().getAttribute('closedby')).toBe('none');
        expect(inside().getByRole('button', { name: 'Deleting…' }).getAttribute('aria-busy')).toBe('true');
        expect(inside().getByRole('status').textContent).toBe('Deleting…');
        expect(field().readOnly).toBe(true);
        expect(pressEscape()).toBe(false);
        fireEvent.click(cancelButton());
        expect(fireEvent.click(link())).toBe(false);
        fireEvent.submit(field().form!);
        expect(dialog().open).toBe(true);
        expect(authChanges).toHaveLength(1);

        await answer(BROKEN);
        await waitFor(() => expect(dialog().dataset.phase).toBe('asking'));
        expect(dialog().getAttribute('closedby')).toBeNull();
        expect(pressEscape()).toBe(true);
        expect(field().readOnly).toBe(false);
    });

    // The account can be gone before its answer is here.
    test('a list that answers 401 meanwhile doesn’t take the page away, and the success then shows', async () => {
        const answer = hold();
        const page = openDialog();

        submit();
        await deleting();
        await readSignedOut(page);
        expect(fullLoads).toEqual([]);

        await answer(GONE);
        expect(await doneTitle()).toBeTruthy();
        expect(fullLoads).toEqual([]);
    });
});

describe('failing', () => {
    test.each(['INVALID_PASSWORD', 'PASSWORD_TOO_LONG'])('%s says it’s not theirs, and the field is empty and focused', async (code) => {
        authServer.answer = { data: null, error: { status: 400, code } };
        openDialog();
        submit();
        await waitFor(() => expect(alerts()).toEqual([NOT_YOURS]));

        expect(field().value).toBe('');
        expect(document.activeElement === field()).toBe(true);
        expect(document.getElementById(field().getAttribute('aria-describedby')!)?.textContent).toBe(NOT_YOURS);
        expect(dialog().dataset.failed).toBeUndefined();
    });

    test.each<[string, Answer | typeof noAnswer, string]>([
        ['too many tries', { data: null, error: { status: 429 }, wait: 240 }, 'Nothing was deleted. That’s a lot of tries in a row. Try again in 4 minutes.'],
        ['a server error', BROKEN, HICCUP],
        ['a proxy’s 502', { data: null, error: { status: 502 } }, UNHEARD],
        ['a proxy’s 504', { data: null, error: { status: 504 } }, UNHEARD],
        ['no answer', noAnswer, UNHEARD],
    ])('%s says so in the sentence’s place, and the password stays', async (_, answer, message) => {
        authServer.answer = answer;
        openDialog();
        submit();
        await waitFor(() => expect(alerts()).toEqual([message]));

        expect(dialog().dataset.failed).toBe('true');
        expect(dialog().dataset.phase).toBe('asking');
        expect(field().value).toBe(TYPED);
    });

    test('offline says only that', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        authServer.answer = noAnswer;
        openDialog();
        submit();

        await waitFor(() => expect(alerts()).toEqual(['You’re offline. Reconnect, then try again.']));
        expect(field().value).toBe(TYPED);
    });

    test('the last message stays through a second try, and the same one again is a new alert', async () => {
        authServer.answer = BROKEN;
        openDialog();
        submit();
        await waitFor(() => expect(alerts()).toEqual([HICCUP]));

        const first = inside().getByRole('alert');
        const answer = hold();

        fireEvent.submit(field().form!);
        await deleting();
        expect(inside().getByRole('alert') === first).toBe(true);
        expect(dialog().dataset.failed).toBe('true');

        await answer(BROKEN);
        await waitFor(() => expect(inside().getByRole('alert') === first).toBe(false));
        expect(alerts()).toEqual([HICCUP]);
    });

    test('a wrong password after a server error takes that message’s place', async () => {
        authServer.answer = BROKEN;
        openDialog();
        submit();
        await waitFor(() => expect(alerts()).toEqual([HICCUP]));
        authServer.answer = WRONG;
        fireEvent.submit(field().form!);

        await waitFor(() => expect(alerts()).toEqual([NOT_YOURS]));
        expect(dialog().dataset.failed).toBeUndefined();
    });

    test.each([
        ['a wrong password', WRONG, NOT_YOURS],
        ['a server error', BROKEN, HICCUP],
    ])('after %s, a list that answers 401 leaves the page again', async (_, answer, message) => {
        authServer.answer = answer;

        const page = openDialog();

        submit();
        await waitFor(() => expect(alerts()).toEqual([message]));
        await readSignedOut(page);

        expect(fullLoads).toEqual(['/signed-out?next=%2Fall']);
    });

    test.each([
        ['a wrong password', WRONG, NOT_YOURS],
        ['a server error', BROKEN, HICCUP],
    ])('after %s, the browser still remembers the reader', async (_, answer, message) => {
        leaveTraces();
        authServer.answer = answer;
        openDialog();
        submit();
        await waitFor(() => expect(alerts()).toEqual([message]));

        expect(traces()).toEqual(['ada@example.com', 'ada@example.com', 'ada@new.example.com', true]);
    });

    test('an ended session leaves for the guest page', async () => {
        authServer.answer = SIGNED_OUT;
        openDialog();
        submit();

        await waitFor(() => expect(fullLoads).toEqual(['/signed-out?next=%2Fall']));
        expect(alerts()).toEqual([]);
    });
});

describe('a try with no answer', () => {
    async function tryUnheard() {
        authServer.answer = noAnswer;

        const page = openDialog();

        submit();
        await waitFor(() => expect(alerts()).toEqual([UNHEARD]));

        return page;
    }

    test('signed out on the next try, the account is gone: it says so, and leaves no trace of the reader', async () => {
        leaveTraces();
        await tryUnheard();
        authServer.answer = SIGNED_OUT;
        fireEvent.submit(field().form!);

        expect(await doneTitle()).toBeTruthy();
        await waitFor(() => expect(traces()).toEqual([null, null, null, false]));
        expect(fullLoads).toEqual([]);
    });

    test('a list that answers 401 meanwhile doesn’t take the page away before that try', async () => {
        const page = await tryUnheard();

        await readSignedOut(page);

        expect(fullLoads).toEqual([]);
        expect(alerts()).toEqual([UNHEARD]);
    });

    test('once cancelled, a list that answers 401 leaves the page again', async () => {
        const page = await tryUnheard();

        fireEvent.click(cancelButton());
        await waitFor(() => expect(document.querySelectorAll('dialog.delete-account')).toHaveLength(0));
        await readSignedOut(page);

        expect(fullLoads).toEqual(['/signed-out?next=%2Fall']);
    });

    test('the page left with it, a list that answers 401 leaves the page again', async () => {
        const page = await tryUnheard();

        page.leave();
        await waitFor(() => expect(document.querySelectorAll('dialog[open]')).toHaveLength(0));
        await readSignedOut(page);

        expect(fullLoads).toEqual(['/signed-out?next=%2Fall']);
    });

    // It says nothing about the try before: with the database down, the session can't be read either.
    test.each([500, 503])('a %s after it promises nothing, and signed out on the try after that is still gone', async (status) => {
        await tryUnheard();
        authServer.answer = { data: null, error: { status } };

        const first = inside().getByRole('alert');

        fireEvent.submit(field().form!);
        await waitFor(() => expect(inside().getByRole('alert') === first).toBe(false));
        expect(alerts()).toEqual([UNHEARD]);

        authServer.answer = SIGNED_OUT;
        fireEvent.submit(field().form!);
        expect(await doneTitle()).toBeTruthy();
    });

    test('a press while offline sends nothing: signed out after it is only signed out', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        authServer.answer = noAnswer;
        openDialog();
        submit();
        await waitFor(() => expect(alerts()).toEqual(['You’re offline. Reconnect, then try again.']));
        delete (navigator as { onLine?: boolean }).onLine;
        authServer.answer = SIGNED_OUT;
        fireEvent.submit(field().form!);

        await waitFor(() => expect(fullLoads).toEqual(['/signed-out?next=%2Fall']));
        expect(dialog().dataset.phase).not.toBe('deleted');
    });

    test('an answer in between settles it: signed out after a wrong password is only signed out', async () => {
        await tryUnheard();
        authServer.answer = WRONG;
        fireEvent.submit(field().form!);
        await waitFor(() => expect(alerts()).toEqual([NOT_YOURS]));
        authServer.answer = SIGNED_OUT;
        submit();

        await waitFor(() => expect(fullLoads).toEqual(['/signed-out?next=%2Fall']));
        expect(dialog().dataset.phase).not.toBe('deleted');
    });
});

describe('deleted', () => {
    // A press in the first 600ms doesn't count. The test says when they are over.
    const setTimer = globalThis.setTimeout;
    let endOfGuard: (() => void) | null = null;

    beforeEach(() => {
        endOfGuard = null;
        // Not a mock: Testing Library would take it for fake timers.
        globalThis.setTimeout = ((run: () => void, ms?: number, ...rest: unknown[]) => {
            if (ms !== 600)
                return setTimer(run, ms, ...rest);

            endOfGuard = run;

            return 0;
        }) as typeof setTimeout;
    });

    afterEach(() => void (globalThis.setTimeout = setTimer));

    const passGuard = () => act(() => endOfGuard!());

    const homeButton = () => inside().getByRole('button', { name: 'Go to Homepage' });

    async function deleteIt() {
        const page = openDialog();

        submit();

        const title = await doneTitle();

        await waitFor(() => expect(document.activeElement === title).toBe(true));

        return page;
    }

    test('says so with the title focused, and the name, email and password are gone', async () => {
        await deleteIt();

        expect(dialog().open).toBe(true);
        expect(dialog().dataset.phase).toBe('deleted');
        expect(document.getElementById(dialog().getAttribute('aria-labelledby')!)?.textContent).toBe('Your Account Was Deleted');
        expect(inside().getByText(/^Your feeds and categories/).textContent).toBe(
            'Your feeds and categories are gone too, and we’ve forgotten what you read.',
        );
        expect(dialog().querySelector('.farewell-card')?.textContent).toBe('Happy Reading, Wherever You GoThanks for reading with us.');

        const described = (await doneTitle()).getAttribute('aria-describedby')!.split(' ');

        expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
            'Your feeds and categories are gone too, and we’ve forgotten what you read.',
            'Happy Reading, Wherever You GoThanks for reading with us.',
        ]);
        expect(field().value).toBe('');
        expect(field().closest('[inert]') !== null).toBe(true);
        expect(inside().getByText('Ada Lovelace').closest('[inert]') !== null).toBe(true);
        expect(inside().getByRole('button', { name: 'Go to Homepage' }).closest('[inert]')).toBeNull();
        expect(fullLoads).toEqual([]);
    });

    test('leaves neither their email nor their id in the browser', async () => {
        leaveTraces();
        await deleteIt();

        await waitFor(() => expect(traces()).toEqual([null, null, null, false]));
    });

    test('the password goes, and the spinner stops, only once the question is out of sight', async () => {
        const { promise, resolve } = Promise.withResolvers<Animation>();
        let stopped = 0;

        HTMLElement.prototype.getAnimations = () => [{ finished: promise, cancel: () => (stopped += 1) } as unknown as Animation];
        await deleteIt();
        expect([field().value, stopped]).toEqual([TYPED, 0]);

        await act(async () => resolve({} as Animation));
        expect([field().value, stopped]).toEqual(['', 1]);
    });

    test('its drawings say nothing to a screen reader', async () => {
        await deleteIt();

        const drawings = [...dialog().querySelectorAll('svg')].filter((drawing) => drawing.closest('.farewell-hand, .farewell-signed'));

        expect(drawings).toHaveLength(4);
        expect(drawings.every((drawing) => drawing.closest('[aria-hidden="true"]') !== null)).toBe(true);
    });

    test('a press meant for Delete Account, which stood there, doesn’t skip it', async () => {
        await deleteIt();
        fireEvent.click(homeButton());
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(pressEscape()).toBe(false);
        expect(fullLoads).toEqual([]);

        passGuard();
        fireEvent.click(homeButton());
        expect(fullLoads).toEqual(['/']);
    });

    test('Go to Homepage loads the homepage afresh', async () => {
        await deleteIt();
        passGuard();
        fireEvent.click(homeButton());

        expect(fullLoads).toEqual(['/']);
    });

    // The homepage can take seconds to come on a slow connection.
    test.each([
        ['Go to Homepage', () => fireEvent.click(homeButton())],
        ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
    ])('after %s the button says it is opening, aloud too, and can be pressed again', async (_, leave) => {
        await deleteIt();
        fireEvent.click(homeButton());
        expect(homeButton().getAttribute('aria-busy')).toBeNull();
        passGuard();
        leave();

        const opening = inside().getByRole('button', { name: 'Opening…' });

        expect(opening.getAttribute('aria-busy')).toBe('true');
        expect(inside().getByRole('status').textContent).toBe('Opening…');
        fireEvent.click(opening);
        expect(fullLoads).toEqual(['/', '/']);
    });

    // A browser asks a page only once whether Escape may close a dialog, so it is told that nothing closes this one.
    test('no Escape closes it, a held one least of all', async () => {
        await deleteIt();
        expect(dialog().getAttribute('closedby')).toBe('none');
        passGuard();
        expect(dialog().getAttribute('closedby')).toBe('none');
        fireEvent.keyDown(document.body, { key: 'Escape', repeat: true });

        expect(fullLoads).toEqual([]);
    });

    test('Escape does too, and the dialog stays until it has', async () => {
        await deleteIt();
        passGuard();

        expect(pressEscape()).toBe(false);
        expect(dialog().open).toBe(true);
        expect(fullLoads).toEqual(['/']);
    });

    test('a list that now answers 401 doesn’t take the page away', async () => {
        await readSignedOut(await deleteIt());

        expect(fullLoads).toEqual([]);
        expect(dialog().dataset.phase).toBe('deleted');
    });

    test('leaving the page from there loads the homepage, as every other page still shows the reader', async () => {
        const page = await deleteIt();

        page.leave();

        await waitFor(() => expect(fullLoads).toEqual(['/']));
    });
});

describe('the page left while deleting', () => {
    async function leaveWhileDeleting() {
        const answer = hold();
        const page = openDialog();

        submit();
        await waitFor(() => expect(authChanges).toHaveLength(1));

        const left = dialog();

        page.leave();
        // Closed, not only taken off the page: left open, it would block the next page until then.
        await waitFor(() => expect(left.open).toBe(false));

        return { page, answer };
    }

    test('a success still ends on the homepage', async () => {
        const { page, answer } = await leaveWhileDeleting();

        expect(fullLoads).toEqual([]);
        await answer(GONE);

        await waitFor(() => expect(fullLoads).toEqual(['/']));
        expect(page.toast.shown).toBeNull();
    });

    test('a success leaves neither their email nor their id in the browser', async () => {
        leaveTraces();

        const { answer } = await leaveWhileDeleting();

        await answer(GONE);
        await waitFor(() => expect(fullLoads).toEqual(['/']));

        await waitFor(() => expect(traces()).toEqual([null, null, null, false]));
    });

    test.each([
        ['a server error', BROKEN, `Couldn’t delete your account. ${HICCUP}`],
        ['a wrong password', WRONG, `Couldn’t delete your account. ${NOT_YOURS}`],
        ['no answer', { data: null, error: { status: 0 } }, 'We didn’t hear back. Your account may already be deleted. Try again to check.'],
    ])('%s is told in a toast', async (_, failure, told) => {
        const { page, answer } = await leaveWhileDeleting();

        await answer(failure);

        await waitFor(() => expect(page.toast.shown).toBe(`error: ${told}`));
        expect(fullLoads).toEqual([]);
    });
});
