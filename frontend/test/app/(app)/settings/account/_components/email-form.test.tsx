// Changing the email in two steps: what is sent, where each answer lands, what is remembered, and where the focus goes.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer, authSession, changedFrom } from '../../../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../../../helpers/navigation';
import type { SessionUser } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { Profiler, useEffect, useState } from 'react';
import { FeedbackProvider, useFeedback } from '../../../../../../src/components/feedback/feedback-store';
import { isNewCodeRemembered, readEmailChange, readPendingEmail, readSignInEmail, rememberEmailChange, rememberPendingEmail, rememberSignInEmail } from '../../../../../../src/features/auth/email-storage';
import { createQueryClient } from '../../../../../../src/lib/query/client';
import { sessionUserKey } from '../../../../../../src/lib/query/keys';

// Loaded after the stub above, or the form would hold the real auth client.
const { EmailForm } = await import('../../../../../../src/app/(app)/settings/account/_components/email-form');

withDom();

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: false, image: null, updatedAt: '2026-12-01T00:00:00.000Z' };

const OK = { data: {}, error: null };
const NO_ANSWER = () => Promise.reject(new TypeError('Failed to fetch'));
const WRONG_CODE = 'That’s not the code we sent. Check the email and try again.';
const TAKEN = 'That email’s already in use. Try another.';
const EXPIRED = 'That code has expired. Get a new one.';
const TOO_MANY = 'That’s one wrong code too many. Get a new one.';
const FIRST_CODE = 'We sent a 6-digit code to new@example.com. It expires in 10 minutes.';
const NEW_CODE = 'We sent a new code to new@example.com. Older ones don’t work anymore.';
const SPAM = 'Didn’t get it? Check your spam folder.';

beforeEach(() => {
    trackNavigations();
    authServer.answer = OK;
    authSession.answer = sessionOf(ADA.email);
    authChanges.length = 0;
    changedFrom.length = 0;
});

afterEach(() => sessionStorage.clear());

function sessionOf(email: string, id = ADA.id) {
    return { data: { user: { ...ADA, id, email } }, error: null };
}

function refused(status: number, code?: string) {
    return { data: null, error: { status, code } };
}

// Everything said aloud, the same words twice too.
const announced: string[] = [];

const said = () => screen.getByRole('status', { name: 'Said' }).textContent;
const toast = () => screen.getByRole('status', { name: 'Toast' }).textContent;

function Heard() {
    const { message, count } = useFeedback((state) => state.said);
    const shown = useFeedback((state) => state.queue.shown);

    useEffect(() => {
        announced.push(message);
    }, [message, count]);

    return (
        <>
            <output aria-label="Said">{message}</output>
            <output aria-label="Toast">{shown && `${shown.tone}: ${shown.lead}. ${shown.message}`}</output>
        </>
    );
}

// Closes the way its row does it: the form goes, and what was typed in New email stays with the row. `leave` takes the row
// away too. `drawn`: how often the form was drawn.
function renderForm(user = ADA) {
    const client = createQueryClient();
    const told = { changed: [] as string[], closed: 0, saving: [] as boolean[] };
    const drawn = { times: 0 };

    client.setQueryData(sessionUserKey(user.id), user);

    function Row() {
        const [isOpen, setIsOpen] = useState(true);
        const [draft, setDraft] = useState('');

        function change(email: string) {
            told.changed.push(email);
            setIsOpen(false);
        }

        function close() {
            told.closed += 1;
            setIsOpen(false);
        }

        if (!isOpen)
            return <button onClick={() => setIsOpen(true)}>Open</button>;

        return (
            <Profiler
                id="form"
                onRender={() => {
                    drawn.times += 1;
                }}
            >
                <EmailForm
                    user={user}
                    codeSentTo={readEmailChange(user.id)}
                    draft={draft}
                    onDraft={setDraft}
                    onChanged={change}
                    onClose={close}
                    onSaving={(isSaving) => told.saving.push(isSaving)}
                />
            </Profiler>
        );
    }

    function page(isShown: boolean) {
        return (
            <QueryClientProvider client={client}>
                <FeedbackProvider>
                    <Heard />
                    {isShown && <Row />}
                </FeedbackProvider>
            </QueryClientProvider>
        );
    }

    const view = render(page(true));

    return {
        client,
        told,
        drawn,
        leave: () => view.rerender(page(false)),
        comeBack: () => view.rerender(page(true)),
        reader: () => client.getQueryData<SessionUser>(sessionUserKey(ADA.id)),
    };
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const newEmail = () => field('New email');
const password = () => field('Current password');
const code = () => field('Code');
const hasFocus = (input: HTMLInputElement) => document.activeElement === input;
const describedBy = (input: HTMLInputElement) => input.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)?.textContent) ?? [];

function stepBox(name: 'ask' | 'code') {
    return document.querySelector<HTMLElement>(`.email-steps > .email-step[data-step="${name}"]`);
}

function press(name: string, step: 'ask' | 'code' = 'code') {
    fireEvent.click(within(stepBox(step)!).getByRole('button', { name }));
}

function sendCode(email = 'new@example.com') {
    fireEvent.change(newEmail(), { target: { value: email } });
    fireEvent.change(password(), { target: { value: 'my password' } });
    fireEvent.submit(newEmail().form!);
}

const paste = (value = '123456') => fireEvent.input(code(), { target: { value }, inputType: 'insertFromPaste' });

const alert = (lead: string) => screen.findByRole('group', { name: lead });

// Step 2 as the reader finds it when they come back from their inbox.
function renderCodeStep() {
    rememberEmailChange(ADA.id, 'new@example.com');

    return renderForm();
}

function holdAnswer() {
    const { promise, resolve } = Promise.withResolvers<Awaited<ReturnType<Extract<typeof authServer.answer, () => unknown>>>>();

    authServer.answer = () => promise;

    return resolve;
}

describe('step 1, the new address and the password', () => {
    test('is what the form opens on, with the focus in New email', () => {
        renderForm();

        expect(hasFocus(newEmail())).toBe(true);
        expect(describedBy(newEmail())).toEqual(['We’ll email you a code to make sure it’s yours.']);
        expect(describedBy(password())).toEqual(['Just checking it’s really you.']);
        expect(screen.getByRole('link', { name: 'Forgot Your Current Password?' }).getAttribute('href')).toBe('/forgot-password');
        expect(stepBox('ask')!.inert).toBe(false);
        expect(stepBox('code') === null).toBe(true);
    });

    test('tells a password manager whose password it is, without showing it', () => {
        renderForm();

        const username = document.querySelector<HTMLInputElement>('input[autocomplete="username"]');

        expect([username?.value, username?.hidden]).toEqual(['ada@example.com', true]);
    });

    test('sends both once, the address in small letters, and says whose page it came from', async () => {
        const { told } = renderForm();

        sendCode('New@Example.com');
        fireEvent.submit(newEmail().form!);
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));

        expect(authChanges).toEqual([{ route: 'requestEmailChange', body: { newEmail: 'new@example.com', password: 'my password' } }]);
        expect(changedFrom).toEqual(['user-1']);
        expect(told.saving).toEqual([true, false]);
    });

    test.each([
        ['something that is no address', 'new@', 'Enter an email address like name@example.com.'],
        ['an empty box', '', 'Enter your new email address.'],
    ])('%s is refused under its field, and nothing is sent', async (_, typed, message) => {
        renderForm();
        sendCode(typed);

        expect(await screen.findByText(message)).toBeTruthy();
        expect(authChanges).toEqual([]);
    });

    test('typing an address draws nothing new, except to take its error away', async () => {
        authServer.answer = refused(400, 'EMAIL_IN_USE');

        const { drawn } = renderForm();

        await Bun.sleep(20);

        const before = drawn.times;

        for (const value of ['n', 'ne', 'new@example.com'])
            fireEvent.change(newEmail(), { target: { value } });

        await Bun.sleep(20);
        expect(drawn.times).toBe(before);

        sendCode();
        await screen.findByText(TAKEN);
        fireEvent.change(newEmail(), { target: { value: 'other@example.com' } });
        // Not by its words: what was said aloud holds them too.
        await waitFor(() => expect(newEmail().getAttribute('aria-invalid')).toBeNull());
        expect(describedBy(newEmail())).toEqual(['We’ll email you a code to make sure it’s yours.']);
    });

    test.each([
        ['INVALID_PASSWORD', 'Current password', 'That’s not your current password. Try again.', ''],
        ['INVALID_EMAIL', 'New email', 'Enter an email address like name@example.com.', 'my password'],
        ['EMAIL_IN_USE', 'New email', TAKEN, 'my password'],
    ])('%s is said under "%s", which gets the focus; only a wrong password is emptied', async (answer, label, message, keptPassword) => {
        authServer.answer = refused(400, answer);
        renderForm();
        sendCode();
        (document.activeElement as HTMLElement).blur();

        await waitFor(() => expect(describedBy(field(label))).toEqual([message]));
        expect(hasFocus(field(label))).toBe(true);
        expect([newEmail().value, password().value]).toEqual(['new@example.com', keptPassword]);
        expect(stepBox('code') === null).toBe(true);
        expect(readEmailChange(ADA.id)).toBeNull();
    });

    test.each([
        ['ada@example.com', 'Ada@Example.com'],
        ['Ada@Example.com', 'ada@example.com'],
    ])('the address the page shows (%s), typed as %s, is said to be theirs already, under New email', async (shown, typed) => {
        authServer.answer = refused(400, 'EMAIL_UNCHANGED');

        const { told } = renderForm({ ...ADA, email: shown });

        sendCode(typed);

        await waitFor(() => expect(describedBy(newEmail())).toEqual(['That’s already your email.']));
        expect(password().value).toBe('my password');
        expect(told.changed).toEqual([]);
    });

    test('an error for the field that has the focus is said aloud', async () => {
        authServer.answer = refused(400, 'EMAIL_IN_USE');
        renderForm();
        sendCode();

        await waitFor(() => expect(said()).toBe(TAKEN));
    });

    test.each([
        ['too many tries', { data: null, error: { status: 429 }, wait: 287 }, 'That’s a lot of tries in a row. Try again in 5 minutes.'],
        ['too many codes', { data: null, error: { status: 429 }, wait: 3600 }, 'You’ve asked for a lot of codes. Try again in 60 minutes.'],
        ['a server error', refused(500), 'That’s a hiccup on our side. Try again in a moment.'],
        ['no answer', NO_ANSWER, 'Frontpage isn’t answering right now. Try again in a few minutes.'],
        ['a refusal without a code', refused(400), 'That’s a hiccup on our side. Try again in a moment.'],
    ])('%s is an alert, and empties nothing', async (_, answer, message) => {
        authServer.answer = answer;
        renderForm();
        sendCode();

        expect((await alert('Couldn’t send a code.')).textContent).toContain(message);
        expect([newEmail().value, password().value]).toEqual(['new@example.com', 'my password']);
        // The content and the buttons: what its height is worked out from.
        expect(newEmail().form!.children).toHaveLength(2);
    });
});

describe('step 2, the code', () => {
    test('takes over once the code is sent: the focus is in Code, and step 1 is out of use, with no password left in it', async () => {
        renderForm();
        sendCode('New@Example.com');

        expect(await screen.findByRole('heading', { name: 'Confirm Your New Email' })).toBeTruthy();
        expect(hasFocus(code())).toBe(true);
        // In the order they are read out.
        expect(describedBy(code())).toEqual([FIRST_CODE, SPAM]);
        expect(stepBox('ask')!.inert).toBe(true);
        expect(password().value).toBe('');
        expect(readEmailChange(ADA.id)).toBe('new@example.com');
        expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('my password');
        expect(code().form!.children).toHaveLength(2);
    });

    test('is there at once when the form is opened again within 10 minutes, with no password anywhere', () => {
        renderCodeStep();

        expect(hasFocus(code())).toBe(true);
        expect(describedBy(code())).toEqual([FIRST_CODE, SPAM]);
        expect(stepBox('ask')!.inert).toBe(true);
        expect(password().value).toBe('');
    });

    // The styles play the swap (account.css, "email-step") unless the step says so.
    test('takes step 1’s place with a swap, but there is none to show when the form opens on it', async () => {
        renderCodeStep();
        expect(stepBox('code')!.dataset.resumed).toBe('true');

        press('Send a New Code');
        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        expect(stepBox('code')!.dataset.resumed).toBeUndefined();
    });

    test.each([
        ['Send a New Code', password],
        ['Use a Different Email', newEmail],
    ])('"%s" goes back to step 1 with the address kept, and the code is no longer waited for', async (way, focused) => {
        renderCodeStep();

        const select = spyOn(HTMLInputElement.prototype, 'select');

        press(way);

        expect(stepBox('code') === null).toBe(true);
        expect(stepBox('ask')!.inert).toBe(false);
        expect(hasFocus(focused())).toBe(true);
        expect(select.mock.contexts.at(-1) === focused()).toBe(true);
        select.mockRestore();
        expect(newEmail().value).toBe('new@example.com');
        expect(readEmailChange(ADA.id)).toBeNull();
    });

    test('"Send a New Code" says why it asks for the password, until one is sent; "Use a Different Email" doesn’t', async () => {
        const why = 'Enter your password and we’ll send a new code.';
        const usual = 'Just checking it’s really you.';

        renderCodeStep();
        press('Use a Different Email');
        expect(describedBy(password())).toEqual([usual]);

        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        press('Send a New Code');
        expect(describedBy(password())).toEqual([why]);

        // A refusal leaves the question as it is.
        authServer.answer = NO_ANSWER;
        sendCode();
        await alert('Couldn’t send a code.');
        expect(describedBy(password())).toEqual([why]);

        authServer.answer = OK;
        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        press('Use a Different Email');
        expect(describedBy(password())).toEqual([usual]);
    });

    test.each([['Send a New Code'], ['Use a Different Email']])('a code sent after "%s" says it is a new one, also when the form is opened again', async (way) => {
        renderForm();
        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        expect(describedBy(code())[0]).toBe(FIRST_CODE);
        expect(isNewCodeRemembered()).toBe(false);

        press(way);
        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        expect(describedBy(code())).toEqual([NEW_CODE, SPAM]);

        fireEvent.keyDown(code(), { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        expect(describedBy(code())).toEqual([NEW_CODE, SPAM]);
    });

    test('keeps the room of both sentences, but only one can be read', async () => {
        renderCodeStep();

        const sentences = [...stepBox('code')!.querySelectorAll('h3 + div > p')];

        expect(sentences.map((sentence) => [sentence.textContent, sentence.getAttribute('aria-hidden')])).toEqual([[FIRST_CODE, null], [NEW_CODE, 'true']]);
    });

    test('a different address can be typed without an error at its first letter, and gets its own code', async () => {
        renderForm();
        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        press('Use a Different Email');
        fireEvent.change(newEmail(), { target: { value: 'o' } });
        await Bun.sleep(20);

        expect(newEmail().getAttribute('aria-invalid')).toBeNull();

        sendCode('other@example.com');

        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        expect(describedBy(code())[0]).toBe('We sent a new code to other@example.com. Older ones don’t work anymore.');
        expect(hasFocus(code())).toBe(true);
    });

    test('Cancel closes the form, and the next time it opens on step 1, empty', () => {
        const { told } = renderCodeStep();

        press('Cancel');

        expect(told.closed).toBe(1);
        expect(readEmailChange(ADA.id)).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        expect(stepBox('code') === null).toBe(true);
        expect(newEmail().value).toBe('');
    });

    test('Escape closes the form but keeps the code: the next time it opens on step 2', () => {
        const { told } = renderCodeStep();

        fireEvent.keyDown(code(), { key: 'Escape' });

        expect(told.closed).toBe(1);
        expect(readEmailChange(ADA.id)).toBe('new@example.com');

        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        expect(hasFocus(code())).toBe(true);
    });

    test('the right code changes the email everywhere in the tab, and nothing about it is remembered', async () => {
        rememberPendingEmail('ada@example.com');
        rememberSignInEmail('ada@example.com');

        const { told, reader } = renderCodeStep();

        paste();

        await waitFor(() => expect(told.changed).toEqual(['new@example.com']));
        expect(authChanges).toEqual([{ route: 'changeEmail', body: { newEmail: 'new@example.com', otp: '123456' } }]);
        expect(changedFrom).toEqual(['user-1']);
        expect(reader()).toMatchObject({ email: 'new@example.com', emailVerified: true });
        expect([readEmailChange(ADA.id), readPendingEmail(), readSignInEmail()]).toEqual([null, null, null]);
        expect(told.saving).toEqual([true, false]);
    });

    test('a pasted code sends itself, once', async () => {
        const answer = holdAnswer();
        const { told } = renderCodeStep();

        paste('123 456');
        await within(stepBox('code')!).findByRole('button', { name: 'Checking…' });
        paste('654321');
        await Bun.sleep(20);
        answer(OK);

        await waitFor(() => expect(told.changed).toHaveLength(1));
        expect(authChanges).toEqual([{ route: 'changeEmail', body: { newEmail: 'new@example.com', otp: '123456' } }]);
    });

    test('a code too short is refused under the box, aloud too, and nothing is sent', async () => {
        renderCodeStep();
        fireEvent.input(code(), { target: { value: '123' }, inputType: 'insertText' });
        fireEvent.submit(code().form!);

        expect(await screen.findByText('Enter the 6-digit code from the email.')).toBeTruthy();
        expect(said()).toBe('Enter the 6-digit code from the email.');
        expect(authChanges).toEqual([]);
    });

    test.each([
        [400, 'INVALID_OTP', WRONG_CODE, 'new@example.com'],
        [400, 'OTP_EXPIRED', EXPIRED, null],
        [403, 'TOO_MANY_ATTEMPTS', TOO_MANY, null],
    ])('%d %s is said under the box, which gets the focus and keeps the code, selected; it is remembered only if it can still work', async (status, answer, message, remembered) => {
        authServer.answer = refused(status, answer);

        const { told } = renderCodeStep();

        code().blur();
        paste();

        // Not for the message: it is read out before the box has it, and the digits are selected last of all.
        await waitFor(() => expect([code().selectionStart, code().selectionEnd]).toEqual([0, 6]));
        expect(describedBy(code())).toEqual([message, FIRST_CODE]);
        expect(hasFocus(code())).toBe(true);
        expect(code().value).toBe('123456');
        expect(told.changed).toEqual([]);
        expect(readEmailChange(ADA.id)).toBe(remembered);
    });

    // The server has deleted the code by then, and would answer "wrong code" even to the right one.
    test.each([
        [400, 'OTP_EXPIRED', EXPIRED],
        [403, 'TOO_MANY_ATTEMPTS', TOO_MANY],
    ])('after %d %s no other try is sent: each gets the same answer, aloud too, until a new code is sent', async (status, answer, message) => {
        authServer.answer = refused(status, answer);
        renderCodeStep();
        paste();
        // Under the box, not only read out: until then the form is busy, and ignores the next try.
        await waitFor(() => expect(describedBy(code())).toContain(message));

        authServer.answer = OK;

        for (const tryAgain of [() => paste('654321'), () => press('Change Email'), () => fireEvent.input(code(), { target: { value: '12' }, inputType: 'insertText' })]) {
            announced.length = 0;
            tryAgain();
            fireEvent.submit(code().form!);
            await waitFor(() => expect(announced).toContain(message));
            await Bun.sleep(20);
            expect(describedBy(code())).toEqual([message, FIRST_CODE]);
            expect(hasFocus(code())).toBe(true);
        }

        expect(authChanges).toHaveLength(1);
        expect(readEmailChange(ADA.id)).toBeNull();

        press('Send a New Code');
        sendCode();
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
        expect(code().getAttribute('aria-invalid')).toBeNull();
        paste('654321');
        await waitFor(() => expect(authChanges.at(-1)).toEqual({ route: 'changeEmail', body: { newEmail: 'new@example.com', otp: '654321' } }));
    });

    test('an address taken meanwhile goes back to step 1, said under New email until another one is typed', async () => {
        authServer.answer = refused(400, 'EMAIL_IN_USE');
        renderCodeStep();
        paste();

        await waitFor(() => expect(describedBy(newEmail())).toEqual([TAKEN]));
        expect(stepBox('code') === null).toBe(true);
        expect(hasFocus(newEmail())).toBe(true);
        expect(readEmailChange(ADA.id)).toBeNull();

        fireEvent.change(newEmail(), { target: { value: 'other@example.com' } });
        await waitFor(() => expect(screen.queryByText(TAKEN) === null).toBe(true));
    });

    test('too many tries is an alert with the wait', async () => {
        authServer.answer = { data: null, error: { status: 429 }, wait: 45 };
        renderCodeStep();
        paste();

        expect((await alert('Couldn’t change your email.')).textContent).toContain('Try again in 45 seconds.');
        expect(code().form!.children).toHaveLength(2);
    });
});

describe('a lost answer is checked before it’s called a failure', () => {
    test.each([
        ['no answer', NO_ANSWER],
        ['a server error', refused(500)],
        ['a refusal without a code', refused(400)],
    ])('%s, and the account has the new address: it changed', async (_, answer) => {
        authServer.answer = answer;
        authSession.answer = sessionOf('new@example.com');

        const { told, reader } = renderCodeStep();

        paste();

        await waitFor(() => expect(told.changed).toEqual(['new@example.com']));
        expect(reader()?.email).toBe('new@example.com');
        expect(authSession.limit instanceof AbortSignal).toBe(true);
    });

    test.each([
        // Only then is it sure that the code still works.
        ['still has the old address', sessionOf('ada@example.com'), 'new@example.com'],
        ['can’t be read', refused(500), null],
        ['is somebody else’s now', sessionOf('new@example.com', 'user-2'), null],
    ])('no answer, and the account %s: an alert, and the code stays in its box', async (_, session, remembered) => {
        authServer.answer = NO_ANSWER;
        authSession.answer = session;

        const { told } = renderCodeStep();

        paste();

        await alert('Couldn’t change your email.');
        expect(told).toEqual({ changed: [], closed: 0, saving: [true, false] });
        expect(code().value).toBe('123456');
        expect(readEmailChange(ADA.id)).toBe(remembered);
    });

    // The library uses a right code up before it writes the user, so a crash may have cost the code; a refused try never does.
    test.each([
        [500, null],
        [429, 'new@example.com'],
    ])('a %d, and the account still has the old address: the code is remembered only if it can still work', async (status, remembered) => {
        authServer.answer = refused(status);
        renderCodeStep();
        paste();

        await alert('Couldn’t change your email.');
        expect(readEmailChange(ADA.id)).toBe(remembered);
    });

    test('trying again after the alert, refused because the address is already theirs: it changed', async () => {
        authServer.answer = NO_ANSWER;

        const { told } = renderCodeStep();

        paste();
        await alert('Couldn’t change your email.');

        authServer.answer = refused(400);
        authSession.answer = sessionOf('new@example.com');
        press('Change Email');

        await waitFor(() => expect(told.changed).toEqual(['new@example.com']));
    });

    test('the account can’t be read either, and a new code is refused because the address is already theirs: it changed', async () => {
        rememberPendingEmail('ada@example.com');
        authServer.answer = NO_ANSWER;
        authSession.answer = refused(500);

        const { told, reader } = renderCodeStep();

        paste();
        await alert('Couldn’t change your email.');
        press('Send a New Code');

        authServer.answer = refused(400, 'EMAIL_UNCHANGED');
        fireEvent.change(password(), { target: { value: 'my password' } });
        fireEvent.submit(password().form!);

        await waitFor(() => expect(told.changed).toEqual(['new@example.com']));
        expect(reader()).toMatchObject({ email: 'new@example.com', emailVerified: true });
        expect([readEmailChange(ADA.id), readPendingEmail()]).toEqual([null, null]);
    });
});

describe('while a request is running', () => {
    test('step 1 can’t be closed', async () => {
        const answer = holdAnswer();
        const { told } = renderForm();

        sendCode();
        await screen.findByRole('button', { name: 'Sending…' });
        press('Cancel', 'ask');
        fireEvent.keyDown(newEmail(), { key: 'Escape' });

        expect(told.closed).toBe(0);
        expect(newEmail().readOnly && password().readOnly).toBe(true);
        answer(OK);
        await waitFor(() => expect(stepBox('code') !== null).toBe(true));
    });

    test('step 2 can’t be closed, and no other code or address asked for', async () => {
        const answer = holdAnswer();
        const { told } = renderCodeStep();

        paste();
        await screen.findByRole('button', { name: 'Checking…' });

        for (const name of ['Send a New Code', 'Use a Different Email', 'Cancel'])
            press(name);

        fireEvent.keyDown(code(), { key: 'Escape' });

        expect(told.closed).toBe(0);
        expect(code().readOnly).toBe(true);
        answer(OK);
        await waitFor(() => expect(told.changed).toHaveLength(1));
    });

    test.each([
        ['step 1', renderForm, () => sendCode(), 'INVALID_PASSWORD', 'That’s not your current password. Try again.'],
        ['step 2', renderCodeStep, () => paste(), 'INVALID_OTP', WRONG_CODE],
    ])('%s left meanwhile: its failure is a toast', async (_, show, send, answered, message) => {
        const answer = holdAnswer();
        const { leave } = show();

        send();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        leave();
        answer(refused(400, answered));

        await waitFor(() => expect(toast()).toBe(`error: Couldn’t change your email. ${message}`));
    });

    test('left while the code is on its way: coming back opens on step 2', async () => {
        const answer = holdAnswer();
        const { leave, comeBack } = renderForm();

        sendCode();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        leave();
        answer(OK);
        await waitFor(() => expect(readEmailChange(ADA.id)).toBe('new@example.com'));
        comeBack();

        expect(hasFocus(code())).toBe(true);
    });

    test('left while the code is checked, and the address was taken: a toast, and coming back starts over', async () => {
        const answer = holdAnswer();
        const { leave, comeBack } = renderCodeStep();

        paste();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        leave();
        answer(refused(400, 'EMAIL_IN_USE'));

        await waitFor(() => expect(toast()).toBe(`error: Couldn’t change your email. ${TAKEN}`));
        expect(readEmailChange(ADA.id)).toBeNull();

        comeBack();
        expect(stepBox('code') === null).toBe(true);
    });

    test.each([
        ['step 1, and the address is already theirs', renderForm, () => sendCode(), refused(400, 'EMAIL_UNCHANGED')],
        ['step 2, and it worked', renderCodeStep, () => paste(), OK],
    ])('left in %s: the email changes, and a name saved meanwhile stays', async (_, show, send, answered) => {
        const answer = holdAnswer();
        const { client, leave, reader } = show();

        send();
        await waitFor(() => expect(authChanges).toHaveLength(1));
        leave();
        client.setQueryData(sessionUserKey(ADA.id), { ...ADA, name: 'Ada King' });
        answer(answered);

        await waitFor(() => expect(reader()?.email).toBe('new@example.com'));
        expect(reader()).toMatchObject({ name: 'Ada King', email: 'new@example.com', emailVerified: true });
        expect(readEmailChange(ADA.id)).toBeNull();
        expect(toast()).toBe('');
    });
});

test.each([
    ['step 1', renderForm, () => sendCode()],
    ['step 2', renderCodeStep, () => paste()],
])('an ended session leaves %s for the guest page instead of showing an error', async (_, show, send) => {
    authServer.answer = refused(401);
    authSession.answer = sessionOf('new@example.com');

    const { told } = show();

    send();

    await waitFor(() => expect(fullLoads).toHaveLength(1));
    expect(fullLoads[0]).toStartWith('/signed-out?next=');
    expect(screen.queryByRole('group', { name: /^Couldn’t/ }) === null).toBe(true);
    expect(told.changed).toEqual([]);
});
