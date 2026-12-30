// The code step after sign-up: what its code box is, when a code sends itself, and what a wrong one shows.

import { withDom } from '../../../helpers/dom';
import { authChanges, authServer, codeSending } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { AuthHeading, AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { codeStepHeading, VERIFY_EMAIL_HEADINGS } from '../../../../src/features/auth/headings';

const { VerifyEmailCodeStep } = await import('../../../../src/features/auth/components/verify-email-code-step');

withDom();

const HEADING = codeStepHeading('ada@example.com');

beforeEach(() => {
    trackNavigations();
    authServer.answer = { data: {}, error: null };
    authChanges.length = 0;
});

const box = () => screen.getByLabelText<HTMLInputElement>('Code');
const button = () => screen.getByRole('button', { name: /Confirm Email|Checking/ });
const sent = () => [{ route: 'verifyEmail' as const, body: { email: 'ada@example.com', otp: '123456' } }];

function renderStep(mayBeConfirmed = false) {
    render(
        <AuthStepProvider>
            <AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />
            <VerifyEmailCodeStep email="ada@example.com" heading={HEADING} accountReady={false} doneHref="/all" mayBeConfirmed={mayBeConfirmed} onChangeEmail={() => {}} onConfirmed={() => {}} onNeedsPassword={() => {}} />
        </AuthStepProvider>,
    );
}

const said = () => screen.getAllByRole('status').at(-1)!.textContent?.trim();
const errorUnderTheBox = () => document.getElementById(`${box().id}-error`)?.textContent;
const paste = (value: string) => fireEvent.input(box(), { target: { value }, inputType: 'insertFromPaste' });

// "Send a New Code" waits a minute, counted in seconds; here they fly by.
async function renderAfterTheWait(mayBeConfirmed = false) {
    const { setTimeout: wait } = globalThis;
    const seconds = spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => wait(run, ms === 1000 ? 0 : ms)) as typeof setTimeout);

    renderStep(mayBeConfirmed);

    while (!screen.queryByRole('button', { name: 'Send a New Code' }))
        await act(async () => Bun.sleep(1));

    seconds.mockRestore();
}

describe('the code box', () => {
    test('is a focused, required box for a one-time code, on the number keys, described by the step', async () => {
        renderStep();

        // The form library focuses a tick later.
        await waitFor(() => expect(document.activeElement === box()).toBe(true));
        expect(['autocomplete', 'inputmode', 'autocapitalize', 'spellcheck', 'aria-required'].map((name) => box().getAttribute(name)))
            .toEqual(['one-time-code', 'numeric', 'none', 'false', 'true']);

        const description = document.getElementById(box().getAttribute('aria-describedby')!);

        expect(description?.textContent).toContain('We sent a 6-digit code to ada@example.com.');
    });

    test.each([
        ['pasted', () => paste('123 456')],
        ['filled in', () => fireEvent.change(box(), { target: { value: '123456' } })],
    ])('a whole code %s is sent by itself, and the reader is loaded', async (_, insert) => {
        renderStep();
        insert();

        await waitFor(() => expect(fullLoads).toEqual(['/all']));
        expect(authChanges).toEqual(sent());
    });

    test('a typed code waits for the button', async () => {
        renderStep();
        fireEvent.input(box(), { target: { value: '123456' }, inputType: 'insertText' });
        await Bun.sleep(20);
        expect(authChanges).toEqual([]);

        fireEvent.click(button());

        await waitFor(() => expect(authChanges).toEqual(sent()));
    });

    test('a second paste while the first is on its way, or after it worked, sends nothing more', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: unknown; error: null }>();

        authServer.answer = () => promise;
        renderStep();
        paste('123456');
        await waitFor(() => expect(button().getAttribute('aria-busy')).toBe('true'));

        paste('654321');
        await Bun.sleep(20);
        resolve({ data: {}, error: null });
        await waitFor(() => expect(fullLoads).toEqual(['/all']));

        paste('111111');
        await Bun.sleep(20);
        expect(authChanges).toHaveLength(1);
    });

    test('a wrong code shows why under the box, and the focus goes back there', async () => {
        authServer.answer = { data: null, error: { status: 400, code: 'INVALID_OTP' } };
        renderStep();
        // Past the first focus, so only the answer can bring it back.
        await waitFor(() => expect(document.activeElement === box()).toBe(true));
        box().blur();
        paste('123456');

        await screen.findByText('That’s not the code we sent. Check the email and try again.');
        expect(box().getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(box().getAttribute('aria-describedby')!.split(' ')[0]!)?.textContent)
            .toBe('That’s not the code we sent. Check the email and try again.');
        await waitFor(() => expect(document.activeElement === box()).toBe(true));
    });

    test('a refused code is selected, each time, so the next one replaces it; a pasted one sends itself again', async () => {
        authServer.answer = { data: null, error: { status: 400, code: 'INVALID_OTP' } };
        renderStep();

        for (const [index, value] of ['123456', '654321'].entries()) {
            paste(value);
            await waitFor(() => expect(authChanges).toHaveLength(index + 1));
            await waitFor(() => expect([box().selectionStart, box().selectionEnd]).toEqual([0, 6]));
            box().setSelectionRange(6, 6);
        }

        expect(authChanges.map(({ body }) => (body as { otp: string }).otp)).toEqual(['123456', '654321']);
    });

    test('a pasted wrong code is said aloud, as the box has the focus already', async () => {
        authServer.answer = { data: null, error: { status: 400, code: 'INVALID_OTP' } };
        renderStep();
        await waitFor(() => expect(document.activeElement === box()).toBe(true));
        paste('123456');

        await waitFor(() => expect(said()).toBe('That’s not the code we sent. Check the email and try again.'));
    });

    // The server sends nothing to a confirmed address and can't say so. A right code called wrong is one sign of it: the
    // answer to the first try got lost on the way.
    test.each([
        ['an address somebody typed', true, false],
        ['a code called wrong', false, true],
    ])('after %s, a new code is only promised to an address that still needs one', async (_what, mayBeConfirmed, isRefused) => {
        await renderAfterTheWait(mayBeConfirmed);

        if (isRefused) {
            authServer.answer = { data: null, error: { status: 400, code: 'INVALID_OTP' } };
            paste('123456');
            await waitFor(() => expect(errorUnderTheBox()).toBeTruthy());
            authServer.answer = { data: {}, error: null };
        }

        fireEvent.click(screen.getByRole('button', { name: 'Send a New Code' }));
        await screen.findByText('Check your inbox.');
        expect(screen.getByText(/^If ada@example\.com still needs confirming, a new code is on its way\./)).toBeTruthy();
        expect(screen.queryByText('New code sent.')).toBeNull();
    });

    // The server has deleted the code by then, and would call even the right one wrong.
    test.each([
        [400, 'OTP_EXPIRED', 'That code has expired. Get a new one.'],
        [403, 'TOO_MANY_ATTEMPTS', 'That’s one wrong code too many. Get a new one.'],
    ])('after %d %s no other try is sent and each gets the same answer, until a new code is sent', async (status, code, message) => {
        authServer.answer = { data: null, error: { status, code } };
        await renderAfterTheWait();
        await waitFor(() => expect(document.activeElement === box()).toBe(true));
        paste('123456');
        await waitFor(() => expect(said()).toBe(message));

        authServer.answer = { data: {}, error: null };

        for (const again of ['654321', '12']) {
            fireEvent.input(box(), { target: { value: again }, inputType: 'insertText' });
            fireEvent.click(button());
            await waitFor(() => expect(errorUnderTheBox()).toBe(message));
        }

        expect(authChanges).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Send a New Code' }));
        await screen.findByText('New code sent.');
        expect(box().getAttribute('aria-invalid')).toBeNull();
        paste('654321');
        await waitFor(() => expect(authChanges).toHaveLength(2));
    });

    test('a new code that can’t be sent says why, and the one they have still works', async () => {
        codeSending.failure = { status: 0, offline: true };
        await renderAfterTheWait();
        fireEvent.click(screen.getByRole('button', { name: 'Send a New Code' }));

        await waitFor(() => expect(screen.getByRole('group').textContent).toContain('offline'));
        expect(screen.queryByText('New code sent.')).toBeNull();
        expect(screen.getByRole('button', { name: 'Send a New Code' })).toBeTruthy();

        paste('123456');
        await waitFor(() => expect(fullLoads).toEqual(['/all']));
        expect(authChanges).toEqual(sent());
    });
});
