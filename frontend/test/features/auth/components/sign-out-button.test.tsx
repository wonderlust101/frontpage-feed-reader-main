// Signing out loads the landing page afresh, so nothing of the reader's stays in memory; a failure keeps the button.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readEmailChange, readPendingEmail, rememberEmailChange, rememberPendingEmail } from '../../../../src/features/auth/email-storage';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { navigations, trackNavigations } from '../../../helpers/navigation';

const { SignOutButton } = await import('../../../../src/features/auth/components/sign-out-button');

withDom();

// The addresses this tab holds for the reader, while a code sent to them can still be entered.
const heldEmails = () => [readEmailChange('user-1'), readPendingEmail()];

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
    rememberEmailChange('user-1', 'new@example.com');
    rememberPendingEmail('ada@example.com');
});

afterEach(() => {
    Reflect.deleteProperty(navigator, 'onLine');
    api.restore();
    sessionStorage.clear();
});

describe('SignOutButton', () => {
    test('a sign-out that works forgets the reader’s addresses and loads / in full', async () => {
        api.answer('POST', '/api/auth/sign-out', { body: { success: true } });

        const { getByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: /Sign Out/ }));

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(heldEmails()).toEqual([null, null]);
    });

    test('a sign-out that fails keeps the button, says why and forgets nothing', async () => {
        api.answer('POST', '/api/auth/sign-out', { status: 500 });

        const { getByRole, findByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: /Sign Out/ }));

        expect(await findByRole('alert')).toBeTruthy();
        expect(navigations).toEqual([]);
        expect(heldEmails()).toEqual(['new@example.com', 'ada@example.com']);
    });

    test('offline it says so, and the next press signs out', async () => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        api.answer('POST', '/api/auth/sign-out', { networkError: true }, { body: { success: true } });

        const { getByRole, findByRole } = render(<SignOutButton />);

        fireEvent.click(getByRole('button', { name: 'Sign Out' }));
        expect((await findByRole('alert')).textContent).toBe('You’re offline. Reconnect, then try again.');

        fireEvent.click(getByRole('button', { name: 'Sign Out' }));
        await waitFor(() => expect(navigations).toEqual(['/']));
    });

    test('at work it keeps the focus, and a second press does nothing', async () => {
        api.answer('POST', '/api/auth/sign-out', { status: 500, held: true });

        const { getByRole, findByRole } = render(<SignOutButton />);
        const button = getByRole('button', { name: 'Sign Out' }) as HTMLButtonElement;

        button.focus();
        fireEvent.click(button);
        await waitFor(() => expect(api.requests.length).toBe(1));
        expect(button.disabled).toBe(false);
        expect(button.getAttribute('aria-busy')).toBe('true');
        fireEvent.click(button);
        api.release();

        expect(await findByRole('alert')).toBeTruthy();
        expect(api.requests.length).toBe(1);
        expect(document.activeElement === button).toBe(true);
    });
});
