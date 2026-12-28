// The Delete account row: its words, the dialog it opens, and that each opening is a new one, so nothing typed comes back.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer } from '../../../../../helpers/auth-client';
import { ADA, renderAccountPage, row, THIS_DEVICE } from '../../../../../helpers/account-page';
import { stubApi } from '../../../../../helpers/api';
import { search, trackNavigations } from '../../../../../helpers/navigation';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { StrictMode } from 'react';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { createQueryClient } from '../../../../../../src/lib/query/client';

// Loaded after the stub above, or it would hold the real auth client.
const { DeleteAccountRow } = await import('../../../../../../src/app/(app)/settings/account/_components/delete-account-row');

withDom();

const originalGetAnimations = HTMLElement.prototype.getAnimations;

beforeEach(() => {
    trackNavigations();
    authServer.answer = { data: null, error: null };
    authChanges.length = 0;
    // happy-dom plays no animations.
    HTMLElement.prototype.getAnimations = () => [];
});

afterEach(() => {
    HTMLElement.prototype.getAnimations = originalGetAnimations;
});

const openButton = () => within(row('Delete account')).getByRole('button', { name: 'Delete Account' });
const dialog = () => document.querySelector<HTMLDialogElement>('dialog.delete-account');
const field = () => within(dialog()!).getByLabelText<HTMLInputElement>('Password');
const cancel = () => fireEvent.click(within(dialog()!).getByRole('button', { name: 'Cancel' }));

test('says what goes with the account', () => {
    renderAccountPage();

    expect(within(row('Delete account')).getByText(/^We’ll delete/).textContent).toBe(
        'We’ll delete your feeds and categories too, and forget what you’ve read. You can’t undo this.',
    );
    expect(dialog()).toBeNull();
});

test('its button opens nothing while another row saves', async () => {
    const { promise, resolve } = Promise.withResolvers<{ data: unknown; error: null }>();

    authServer.answer = () => promise;
    renderAccountPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Ada King' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Name' }));
    await waitFor(() => expect(openButton().getAttribute('aria-disabled')).toBe('true'));
    fireEvent.click(openButton());

    expect(dialog()).toBeNull();

    resolve({ data: { status: true }, error: null });
    await screen.findByText('Saved just now');
    fireEvent.click(openButton());
    expect(dialog()?.open).toBe(true);
});

test('cancelled and opened again, the field is empty and no message shows', async () => {
    authServer.answer = { data: null, error: { status: 500 } };
    renderAccountPage();
    fireEvent.click(openButton());
    fireEvent.change(field(), { target: { value: 'analytical-engine' } });
    fireEvent.submit(field().form!);
    await within(dialog()!).findByText('Nothing was deleted.');
    cancel();
    await waitFor(() => expect(dialog() === null).toBe(true));
    fireEvent.click(openButton());

    expect(dialog()?.open).toBe(true);
    expect(field().value).toBe('');
    expect(within(dialog()!).queryByRole('alert')).toBeNull();
});

test('the password stays until the closing animation has ended, then leaves the page', async () => {
    const { promise, resolve } = Promise.withResolvers<Animation>();

    HTMLElement.prototype.getAnimations = () => [{ finished: promise } as unknown as Animation];
    renderAccountPage();
    fireEvent.click(openButton());
    fireEvent.change(field(), { target: { value: 'analytical-engine' } });
    cancel();
    await act(settle);

    expect(dialog()?.open).toBe(false);
    expect(field().value).toBe('analytical-engine');

    await act(async () => resolve({} as Animation));
    expect(dialog()).toBeNull();
});

// null: while the animation still plays. A number: that many turns of the microtask queue after it ended, so the press and
// the end reach React together, in either order.
test.each([null, 0, 1, 2, 3, 4, 5, 6])('pressed as the last one closes (%p), its button opens a new, empty dialog that stays', async (turns) => {
    const { promise, resolve } = Promise.withResolvers<Animation>();

    HTMLElement.prototype.getAnimations = () => [{ finished: promise } as unknown as Animation];
    renderAccountPage();
    fireEvent.click(openButton());
    fireEvent.change(field(), { target: { value: 'analytical-engine' } });
    cancel();

    if (turns === null)
        fireEvent.click(openButton());

    await act(async () => {
        resolve({} as Animation);

        for (let turn = 0; turn < (turns ?? 0); turn += 1)
            await null;

        if (turns !== null)
            openButton().click();
    });

    expect(document.querySelectorAll('dialog.delete-account')).toHaveLength(1);
    expect(dialog()?.open).toBe(true);
    expect(field().value).toBe('');
});

test('stays open in React’s development mode, which closes and reopens it as it mounts', async () => {
    render(
        <StrictMode>
            <QueryClientProvider client={createQueryClient()}>
                <FeedbackProvider>
                    <DeleteAccountRow user={ADA} isAsked={false} onReached={() => {}} isLocked={false} />
                </FeedbackProvider>
            </QueryClientProvider>
        </StrictMode>,
    );
    fireEvent.click(openButton());
    await act(settle);

    expect(dialog()?.open).toBe(true);
});

// Long enough for anything that was going to happen on its own.
function settle() {
    return new Promise((resolve) => setTimeout(resolve, 20));
}

describe('come to from Ctrl K (?open=delete)', () => {
    beforeEach(() => {
        history.replaceState(null, '', '/settings/account?open=delete');
        search.params = new URLSearchParams('open=delete');
    });

    afterEach(() => {
        search.params = new URLSearchParams();
        history.replaceState(null, '', '/all');
    });

    test('its button has the focus, nothing opens, and the address is cleaned', () => {
        renderAccountPage();

        expect(document.activeElement === openButton()).toBe(true);
        expect(dialog()).toBeNull();
        expect(window.location.pathname + window.location.search).toBe('/settings/account');
    });

    // It is unseen until then, and what is unseen can't take the focus.
    test('it waits for the devices above it, and takes the focus once', async () => {
        const api = stubApi();

        api.answer('GET', '/api/devices', { body: { devices: [THIS_DEVICE] }, held: true });
        renderAccountPage({ devices: null });
        expect(document.activeElement === openButton()).toBe(false);

        api.release();
        await waitFor(() => expect(document.activeElement === openButton()).toBe(true));

        const editName = screen.getByRole('button', { name: 'Edit Name' });

        editName.focus();
        fireEvent.click(editName);
        expect(document.activeElement === openButton()).toBe(false);
        api.restore();
    });

    test('a reader who has opened a row meanwhile keeps the focus there', async () => {
        const api = stubApi();

        api.answer('GET', '/api/devices', { body: { devices: [THIS_DEVICE] }, held: true });
        renderAccountPage({ devices: null });
        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));

        const name = screen.getByRole('textbox', { name: 'Name' });

        expect(document.activeElement === name).toBe(true);
        api.release();
        await within(row('Devices')).findByText('Firefox on Linux');
        expect(document.activeElement === name).toBe(true);
        api.restore();
    });

    test('it takes the focus when the devices didn’t show up, too', async () => {
        const api = stubApi();

        api.answer('GET', '/api/devices', { status: 400, body: { error: { code: 'x', message: '', retryable: false } } });
        renderAccountPage({ devices: null });

        await waitFor(() => expect(document.activeElement === openButton()).toBe(true));
        api.restore();
    });
});
