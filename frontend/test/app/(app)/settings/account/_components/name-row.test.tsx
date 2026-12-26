// The name row, opened and saved in place: what is sent, what the reader sees and hears, and where focus goes.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer } from '../../../../../helpers/auth-client';
import { ADA, renderAccountPage, row } from '../../../../../helpers/account-page';
import { fullLoads, trackNavigations } from '../../../../../helpers/navigation';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';

withDom();

beforeEach(() => {
    trackNavigations();
    authServer.answer = { data: { status: true }, error: null };
    authChanges.length = 0;
});

const editButton = () => screen.getByRole('button', { name: 'Edit Name' });
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
const saveButton = () => screen.getByRole('button', { name: /^Sav/ });
const sticker = () => row('Name').querySelector('[data-sticker]')?.textContent;
const pill = (words: string) => within(row('Name')).getByText(words).closest('.status-pill');

function openWith(name: string) {
    fireEvent.click(editButton());
    fireEvent.change(field(), { target: { value: name } });
}

describe('opening and closing', () => {
    test('shows the name as text; Edit Name opens the field with it, focused and selected', () => {
        renderAccountPage();
        expect(within(row('Name')).getByText('Ada Lovelace')).toBeTruthy();

        fireEvent.click(editButton());

        expect(field().value).toBe('Ada Lovelace');
        expect(document.activeElement === field()).toBe(true);
        expect(field().selectionEnd! - field().selectionStart!).toBe('Ada Lovelace'.length);
    });

    test.each([
        ['Discard', () => fireEvent.click(screen.getByRole('button', { name: 'Discard' }))],
        ['Escape', () => fireEvent.keyDown(field(), { key: 'Escape' })],
    ])('%s puts the saved name back, sends nothing and returns focus to Edit Name', (_, close) => {
        renderAccountPage();
        openWith('Grace');
        close();

        expect(within(row('Name')).getByText('Ada Lovelace')).toBeTruthy();
        expect(document.activeElement === editButton()).toBe(true);
        expect(authChanges).toHaveLength(0);

        fireEvent.click(editButton());
        expect(field().value).toBe('Ada Lovelace');
    });

    test('leaving the page closes the row and forgets "Saved just now"', async () => {
        const page = renderAccountPage();

        openWith('Ada King');
        fireEvent.click(saveButton());
        await screen.findByText('Saved just now');
        page.leave();
        page.comeBack();

        await waitFor(() => expect(screen.queryByText('Saved just now')).toBeNull());
        expect(within(row('Name')).getByText('Ada King')).toBeTruthy();

        fireEvent.click(editButton());
        page.leave();
        page.comeBack();

        await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull());
    });
});

describe('while editing', () => {
    test('Escape that only cancels a word being composed (Japanese, Chinese) keeps the form', () => {
        renderAccountPage();
        openWith('エイダ');
        fireEvent.keyDown(field(), { key: 'Escape', isComposing: true });

        expect(field().value).toBe('エイダ');
    });

    test('a change shows "Not saved yet" and the sticker keeps the old initials', () => {
        renderAccountPage();
        fireEvent.click(editButton());
        expect(pill('Not saved yet')?.classList.contains('invisible')).toBe(true);

        fireEvent.change(field(), { target: { value: 'Grace Hopper' } });

        expect(pill('Not saved yet')?.classList.contains('invisible')).toBe(false);
        expect(sticker()).toBe('AL');
    });

    test('saving with nothing changed says "Nothing to save", until the next change, and sends nothing', async () => {
        const { said } = renderAccountPage();

        openWith('  Ada Lovelace ');
        fireEvent.click(saveButton());

        await waitFor(() => expect(pill('Nothing to save')?.classList.contains('invisible')).toBe(false));
        expect(said).toEqual(['Nothing to save']);
        expect(authChanges).toHaveLength(0);

        fireEvent.change(field(), { target: { value: 'Grace' } });
        expect(pill('Not saved yet')?.classList.contains('invisible')).toBe(false);
    });

    test.each([
        ['', 'Enter your name.'],
        ['x'.repeat(101), 'Use at most 100 characters.'],
    ])('%j is refused under the field, and nothing is sent', async (name, message) => {
        renderAccountPage();
        openWith(name);
        fireEvent.click(saveButton());

        expect(await screen.findByText(message)).toBeTruthy();
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement === field()).toBe(true);
        expect(authChanges).toHaveLength(0);
    });
});

describe('an error, for someone who can’t see it', () => {
    test.each([
        ['', { data: { status: true }, error: null }, 'Enter your name.'],
        ['Grace', { data: null, error: { status: 500 } }, 'Accounts are taking a short break. Try again in a few minutes.'],
    ])('is said when Enter was pressed in the field (%j), since focus then has nowhere to move', async (name, answer, message) => {
        const { said } = renderAccountPage();

        authServer.answer = answer;
        openWith(name);
        fireEvent.submit(field().form!);

        await screen.findByText(message);
        expect(said).toEqual([message]);
    });

    test('is left to the field when focus moves there from Save Name', async () => {
        const { said } = renderAccountPage();

        openWith('');
        saveButton().focus();
        fireEvent.click(saveButton());

        await screen.findByText('Enter your name.');
        expect(document.activeElement === field()).toBe(true);
        expect(said).toEqual([]);
    });
});

describe('saving', () => {
    test('nothing interrupts it: typing, Discard, Escape and the other rows wait, so a failure has its form to show in', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: null; error: { status: number } }>();

        authServer.answer = () => promise;
        renderAccountPage();
        openWith('Grace Hopper');
        fireEvent.click(saveButton());
        await screen.findByRole('button', { name: 'Saving…' });

        expect(field().readOnly).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
        fireEvent.keyDown(field(), { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));
        expect(field().value).toBe('Grace Hopper');
        expect(screen.queryByLabelText('Current password')).toBeNull();

        resolve({ data: null, error: { status: 500 } });
        expect(await screen.findByText(/taking a short break/)).toBeTruthy();
        expect(field().readOnly).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));
        expect(screen.getByLabelText('Current password')).toBeTruthy();
    });

    test('sends the trimmed name once, even when pressed twice, and says it is saving', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: unknown; error: null }>();

        authServer.answer = () => promise;
        renderAccountPage();
        openWith('  Ada King ');
        fireEvent.click(saveButton());
        fireEvent.submit(field().form!);

        expect((await screen.findByRole('button', { name: 'Saving…' })).getAttribute('aria-busy')).toBe('true');
        fireEvent.submit(field().form!);
        resolve({ data: { status: true }, error: null });

        await screen.findByText('Saved just now');
        expect(authChanges).toEqual([{ route: 'updateUser', body: { name: 'Ada King' } }]);
    });

    test('a slow one is said aloud after a second, as the words are only on the button', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: unknown; error: null }>();
        const { said } = renderAccountPage();

        authServer.answer = () => promise;
        openWith('Ada King');
        fireEvent.submit(field().form!);

        await waitFor(() => expect(said).toEqual(['Saving…']), { timeout: 1500 });
        resolve({ data: { status: true }, error: null });
        await waitFor(() => expect(said).toEqual(['Saving…', 'Name saved. You’re now Ada King.']));
    });

    test('one that fails after the page was left is told in a toast', async () => {
        const { promise, resolve } = Promise.withResolvers<{ data: null; error: { status: number } }>();
        const page = renderAccountPage();

        authServer.answer = () => promise;
        openWith('Ada King');
        fireEvent.click(saveButton());
        await waitFor(() => expect(authChanges).toHaveLength(1));
        page.leave();
        resolve({ data: null, error: { status: 500 } });

        await waitFor(() => expect(page.toast.shown).toBe('error: Couldn’t save your name. Accounts are taking a short break. Try again in a few minutes.'));
    });

    test('then the row, its sticker and the header show the new name, said once, with focus back on Edit Name', async () => {
        const { said } = renderAccountPage();

        openWith('Grace Hopper');
        fireEvent.click(saveButton());
        await screen.findByText('Saved just now');

        expect(within(row('Name')).getByText('Grace Hopper')).toBeTruthy();
        expect(sticker()).toBe('GH');
        expect(await screen.findByRole('button', { name: /Account menu for Grace Hopper/ })).toBeTruthy();
        expect(said).toEqual(['Name saved. You’re now Grace Hopper.']);
        expect(document.activeElement === editButton()).toBe(true);
    });

    test('opening the row again takes "Saved just now" away', async () => {
        renderAccountPage();
        openWith('Ada King');
        fireEvent.click(saveButton());
        await screen.findByText('Saved just now');
        fireEvent.click(editButton());

        expect(screen.queryByText('Saved just now')).toBeNull();
    });

    test.each([
        ['a server error', { data: null, error: { status: 500 } }, 'Accounts are taking a short break. Try again in a few minutes.'],
        ['no connection', () => Promise.reject(new TypeError('Failed to fetch')), 'Frontpage isn’t answering right now. Try again in a few minutes.'],
        ['a name the server refuses', { data: null, error: { status: 400, code: 'INVALID_NAME' } }, 'Enter a name of up to 100 characters.'],
    ])('after %s the typed name stays, with why under it', async (_, answer, message) => {
        authServer.answer = answer;
        renderAccountPage();
        openWith('Grace Hopper');
        fireEvent.click(saveButton());

        expect(await screen.findByText(message)).toBeTruthy();
        expect(field().value).toBe('Grace Hopper');
        expect(sticker()).toBe('AL');
        expect(screen.getByRole('button', { name: new RegExp(ADA.name) })).toBeTruthy();
    });

    test('an ended session leaves for the guest page instead of showing an error', async () => {
        authServer.answer = { data: null, error: { status: 401, code: 'UNAUTHORIZED' } };
        renderAccountPage();
        openWith('Grace Hopper');
        fireEvent.click(saveButton());

        await waitFor(() => expect(fullLoads).toHaveLength(1));
        expect(fullLoads[0]).toStartWith('/signed-out?next=');
        expect(field().getAttribute('aria-invalid')).toBeNull();
    });
});
