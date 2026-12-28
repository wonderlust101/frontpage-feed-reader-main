// The code step after sign-up: what its code box is, when a code sends itself, and what a wrong one shows.

import { withDom } from '../../../helpers/dom';
import { authChanges, authServer } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { AuthHeading, AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { VERIFY_EMAIL_HEADINGS } from '../../../../src/features/auth/headings';

const { VerifyEmailCodeStep } = await import('../../../../src/features/auth/components/verify-email-code-step');

withDom();

beforeEach(() => {
    trackNavigations();
    authServer.answer = { data: {}, error: null };
    authChanges.length = 0;
});

const box = () => screen.getByLabelText<HTMLInputElement>('Code');
const button = () => screen.getByRole('button', { name: /Confirm Email|Checking/ });
const sent = () => [{ route: 'verifyEmail' as const, body: { email: 'ada@example.com', otp: '123456' } }];

function renderStep() {
    render(
        <AuthStepProvider>
            <AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />
            <VerifyEmailCodeStep email="ada@example.com" accountReady={false} doneHref="/all" onChangeEmail={() => {}} />
        </AuthStepProvider>,
    );
}

const paste = (value: string) => fireEvent.input(box(), { target: { value }, inputType: 'insertFromPaste' });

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
});
