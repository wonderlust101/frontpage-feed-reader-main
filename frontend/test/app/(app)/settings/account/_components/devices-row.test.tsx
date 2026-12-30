// The devices row on the Account page: what each device says, signing one or all the others out, and a list that is loading
// or didn't show up. The API is stubbed; an unplanned request fails the test.

import { withDom } from '../../../../../helpers/dom';
import { authChanges, authServer } from '../../../../../helpers/auth-client';
import { renderAccountPage, row, THIS_DEVICE } from '../../../../../helpers/account-page';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { fullLoads, trackNavigations } from '../../../../../helpers/navigation';
import type { Device } from '@frontpage/shared';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';

const { markSignedOut } = await import('../../../../../../src/app/(app)/settings/account/_lib/devices-query');

withDom();

const IPHONE: Device = { id: 'iphone', name: 'Safari on iOS', kind: 'phone', ipAddress: '198.51.100.24', signedInAt: '2026-12-05T12:00:00.000Z', lastActiveAt: '2026-12-23T12:00:00.000Z', isCurrent: false };
const WINDOWS: Device = { id: 'windows', name: 'Chrome on Windows', kind: 'computer', ipAddress: null, signedInAt: '2025-11-20T12:00:00.000Z', lastActiveAt: '2026-12-09T12:00:00.000Z', isCurrent: false };
const UNKNOWN: Device = { id: 'unknown', name: null, kind: 'unknown', ipAddress: '2001:db8:85a3:8d3:1319:8a2e:370:7348', signedInAt: '2026-12-02T12:00:00.000Z', lastActiveAt: '2026-12-02T12:00:00.000Z', isCurrent: false };
const ALL = [THIS_DEVICE, IPHONE, WINDOWS];
const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: 'Something went wrong', retryable: false } } };

let api: ApiStub;

beforeEach(() => {
    // A day in another year is said with its year.
    setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
    trackNavigations();
    authServer.answer = { data: { token: null }, error: null };
    authChanges.length = 0;
    api = stubApi();
});

afterEach(() => {
    setSystemTime();
    api.restore();
});

const devices = () => within(row('Devices'));
const items = () => devices().getAllByRole('listitem');
const isLoading = () => row('Devices').querySelector('[data-loading]') !== null;
// What each shows: a signed-out row keeps its old words and button unseen, for their height.
const texts = () => items().map((item) => shownText(item));
const signOut = (name: string) => devices().getByRole('button', { name: `Sign Out ${name}` });
const signedOutButtonIsBusy = () => items()[1]!.querySelector('button')?.getAttribute('aria-busy') === 'true';
const others = () => devices().queryByRole('button', { name: /Other Devices$/ });
// Every request also says whose devices the page shows.
const sent = () => api.requests.filter(({ method }) => method === 'DELETE').map(({ path }) => path);

function shownText(item: HTMLElement): string {
    const copy = item.cloneNode(true) as HTMLElement;

    copy.querySelectorAll('.invisible').forEach((unseen) => unseen.remove());

    return copy.textContent;
}

// To another tab and back: the query cache listens on the window.
const lookAway = () => act(() => window.dispatchEvent(new Event('visibilitychange')));

// The list comes back on its own, or late: focus must not fall to the top of the page.
const day = (iso: string, year?: 'numeric') => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year });
const firstDevice = `Firefox on LinuxThis deviceSigned in ${day(THIS_DEVICE.signedInAt)} from 203.0.113.7`;

describe('the list', () => {
    test('this device is first and has no button; each other says when it was active and where it signed in from', () => {
        renderAccountPage({ devices: ALL });

        expect(texts()[0]).toBe(firstDevice);
        expect(within(items()[0]!).queryByRole('button')).toBeNull();
        expect(texts()[1]).toStartWith(`Safari on iOSActive around ${day(IPHONE.lastActiveAt)} · Signed in ${day(IPHONE.signedInAt)} from 198.51.100.24`);
        // No address: that part is left out. Another year is said.
        expect(texts()[2]).toStartWith(`Chrome on WindowsActive around ${day(WINDOWS.lastActiveAt)} · Signed in ${day(WINDOWS.signedInAt, 'numeric')}Sign Out`);
        expect(api.requests).toEqual([]);
    });

    test('a browser we don’t know is "Unknown device", told apart by its description', () => {
        renderAccountPage({ devices: [THIS_DEVICE, UNKNOWN] });

        const button = signOut('Unknown device');

        expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toContain('2001:db8:85a3:8d3:1319:8a2e:370:7348');
    });

    test.each([
        ['two others', ALL, 'Sign Out 2 Other Devices', false],
        ['one other', [THIS_DEVICE, IPHONE], undefined, false],
        ['no other', [THIS_DEVICE], undefined, true],
    ])('%s', (_, list, all, isOnly) => {
        renderAccountPage({ devices: list });

        expect(others()?.textContent ?? undefined).toEqual(all === undefined ? undefined : expect.stringContaining(all));
        expect(devices().queryByText('You’re only signed in here.', { ignore: '[aria-hidden="true"]' }) !== null).toBe(isOnly);
    });
});

describe('signing one out', () => {
    test('pressed twice it is sent once; then the row keeps its place, says so and takes the focus', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 204, held: true });
        renderAccountPage({ devices: ALL });

        const button = signOut('Safari on iOS');

        button.focus();
        fireEvent.click(button);
        fireEvent.click(button);
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.textContent).toContain('Signing Out…');

        await waitFor(() => expect(sent()).toHaveLength(1));
        act(() => api.release());
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));

        expect(sent()).toEqual(['/api/devices/iphone']);
        expect(shownText(document.activeElement as HTMLElement)).toBe('Safari on iOSSigned out just now');
        // Its button is unseen, not gone: the rows below stay where they are at any width.
        expect(button.classList.contains('invisible')).toBe(true);
        expect(texts()[2]).toStartWith('Chrome on Windows');
        // One other is left, and it has its own button.
        expect(others()).toBeNull();
    });

    test('focus that has moved on is left alone, and it is said aloud instead', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 204, held: true });

        const { said } = renderAccountPage({ devices: ALL });
        const elsewhere = signOut('Chrome on Windows');

        fireEvent.click(signOut('Safari on iOS'));
        elsewhere.focus();
        await waitFor(() => expect(sent()).toHaveLength(1));
        act(() => api.release());
        await waitFor(() => expect(said).toEqual(['Signed out Safari on iOS.']));

        expect(document.activeElement === elsewhere).toBe(true);
    });

    test('one that was already signed out elsewhere (404) counts as signed out', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 404, body: { error: { code: 'device_not_found', message: 'Device not found', retryable: false } } });
        renderAccountPage({ devices: ALL });
        fireEvent.click(signOut('Safari on iOS'));

        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));
    });

    test('a failure keeps the button and the device’s facts, says why there and aloud, and can be tried again', async () => {
        api.answer('DELETE', '/api/devices/iphone', SERVER_ERROR, { status: 204 });

        const { said } = renderAccountPage({ devices: ALL });

        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(texts()[1]).toContain('Couldn’t sign out. That’s a hiccup on our side. Try again in a moment.'));

        expect(texts()[1]).toContain('from 198.51.100.24');
        expect(said).toEqual(['Couldn’t sign out Safari on iOS. That’s a hiccup on our side. Try again in a moment.']);

        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));
    });

    test('a failure that comes once another button has signed it out is not said', async () => {
        api.answer('DELETE', '/api/devices/iphone', { ...SERVER_ERROR, held: true });

        const { said, client } = renderAccountPage({ devices: ALL });

        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(sent()).toHaveLength(1));
        act(() => markSignedOut(client, 'others'));
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));
        await act(async () => api.release());
        await waitFor(() => expect(signedOutButtonIsBusy()).toBe(false));

        expect(said.join()).not.toContain('Couldn’t');
    });

    test('a failure after the page was left is a toast', async () => {
        api.answer('DELETE', '/api/devices/iphone', { ...SERVER_ERROR, held: true });

        const { toast, leave } = renderAccountPage({ devices: ALL });

        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(sent()).toHaveLength(1));
        leave();
        act(() => api.release());

        await waitFor(() => expect(toast.shown).toBe('error: Couldn’t sign out Safari on iOS. That’s a hiccup on our side. Try again in a moment.'));
    });

    test('one that takes over a second is said aloud, as the spinner isn’t', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 204, held: true });

        const { said } = renderAccountPage({ devices: ALL });

        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(said).toEqual(['Signing out…']), { timeout: 4000 });
        act(() => api.release());
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));
    });

    test('a 401 ends this session', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });
        renderAccountPage({ devices: ALL });
        fireEvent.click(signOut('Safari on iOS'));

        await waitFor(() => expect(fullLoads).toHaveLength(1));
        expect(texts()[1]).not.toContain('Couldn’t');
    });
});

describe('signing out all the others', () => {
    test('every other says so, and "You’re only signed in here." takes the button’s place and the focus', async () => {
        api.answer('DELETE', '/api/devices', { status: 204 });

        const { said } = renderAccountPage({ devices: ALL });
        const button = others()!;

        button.focus();
        fireEvent.click(button);
        fireEvent.click(button);
        await waitFor(() => expect(texts().slice(1)).toEqual(['Safari on iOSSigned out just now', 'Chrome on WindowsSigned out just now']));

        expect(sent()).toEqual(['/api/devices']);
        expect(texts()[0]).toStartWith('Firefox on LinuxThis device');
        expect(document.activeElement?.textContent).toBe('You’re only signed in here.');
        expect(said).toEqual([]);
    });

    test('the stickers peel off one after another; one signed out alone peels at once', async () => {
        const animate = HTMLElement.prototype.animate;
        const delays: (number | undefined)[] = [];

        HTMLElement.prototype.animate = function (_, timing) {
            delays.push((timing as KeyframeAnimationOptions).delay);
        } as HTMLElement['animate'];

        try {
            api.answer('DELETE', '/api/devices', { status: 204 });
            api.answer('DELETE', '/api/devices/windows', { status: 204 });

            const page = renderAccountPage({ devices: ALL });

            fireEvent.click(others()!);
            await waitFor(() => expect(texts()[2]).toBe('Chrome on WindowsSigned out just now'));
            expect(delays).toEqual([0, 60]);

            page.unmount();
            delays.length = 0;
            renderAccountPage({ devices: ALL });
            fireEvent.click(signOut('Chrome on Windows'));
            await waitFor(() => expect(texts()[2]).toBe('Chrome on WindowsSigned out just now'));
            expect(delays).toEqual([0]);
        } finally {
            HTMLElement.prototype.animate = animate;
        }
    });

    test('focus on a row’s button it signs out goes to that row’s words', async () => {
        api.answer('DELETE', '/api/devices', { status: 204, held: true });
        renderAccountPage({ devices: ALL });
        fireEvent.click(others()!);
        await waitFor(() => expect(sent()).toHaveLength(1));
        signOut('Chrome on Windows').focus();
        act(() => api.release());
        await waitFor(() => expect(texts()[2]).toBe('Chrome on WindowsSigned out just now'));

        expect(shownText(document.activeElement as HTMLElement)).toBe('Chrome on WindowsSigned out just now');
    });

    test('its button, spinner and failure stay in sight when another sign-out leaves only one device', async () => {
        api.answer('DELETE', '/api/devices', { ...SERVER_ERROR, held: true });
        api.answer('DELETE', '/api/devices/iphone', { status: 204 });
        renderAccountPage({ devices: ALL });
        fireEvent.click(others()!);
        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));

        expect(devices().getByRole('button', { name: 'Signing Out…' }).getAttribute('aria-busy')).toBe('true');

        act(() => api.release());
        await waitFor(() => expect(row('Devices').textContent).toContain('Couldn’t sign out your other devices.'));
        expect(devices().getByRole('button', { name: 'Sign Out 1 Other Device' })).not.toBeNull();
    });

    test('a failure says why by the button', async () => {
        api.answer('DELETE', '/api/devices', { networkError: true });

        const { said } = renderAccountPage({ devices: ALL });

        fireEvent.click(others()!);
        await waitFor(() => expect(row('Devices').textContent).toContain('Couldn’t sign out your other devices. Frontpage isn’t answering right now. Try again in a few minutes.'));

        expect(others()).not.toBeNull();
        expect(said).toEqual(['Couldn’t sign out your other devices. Frontpage isn’t answering right now. Try again in a few minutes.']);
    });
});

describe('beside a password change', () => {
    async function changePassword({ signsOutOthers }: { signsOutOthers: boolean }) {
        fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));
        fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old password' } });
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'a new password' } });

        if (!signsOutOthers)
            fireEvent.click(screen.getByRole('checkbox', { name: /^Sign out other devices/ }));

        fireEvent.submit(screen.getByLabelText<HTMLInputElement>('Current password').form!);
        await waitFor(() => expect(row('Password').textContent).toContain('Changed just now'));
    }

    test('with the box ticked every other device is signed out here too; the focus stays with the password', async () => {
        renderAccountPage({ devices: ALL });
        await changePassword({ signsOutOthers: true });
        await waitFor(() => expect(texts().slice(1)).toEqual(['Safari on iOSSigned out just now', 'Chrome on WindowsSigned out just now']));

        expect(document.activeElement === screen.getByRole('button', { name: 'Change Password' })).toBe(true);
    });

    test('unticked, none is', async () => {
        renderAccountPage({ devices: ALL });
        await changePassword({ signsOutOthers: false });

        expect(row('Devices').textContent).not.toContain('Signed out just now');
    });

    test('a list still on its way is read again, so it can’t bring them back', async () => {
        api.answer('GET', '/api/devices', { body: { devices: ALL }, held: true }, { body: { devices: [THIS_DEVICE] } });
        renderAccountPage({ devices: null });
        await waitFor(() => expect(api.requests).toHaveLength(1));
        await changePassword({ signsOutOthers: true });
        act(() => api.release());

        await waitFor(() => expect(texts()).toEqual([firstDevice]));
        expect(api.requests).toHaveLength(2);
    });

    // The change gives this browser a new session: a request with the old one would answer 401 and sign the reader out.
    test('while it saves, no device can be signed out', async () => {
        authServer.answer = () => new Promise(() => {});
        renderAccountPage({ devices: ALL });
        fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));
        fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old password' } });
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'a new password' } });
        fireEvent.submit(screen.getByLabelText<HTMLInputElement>('Current password').form!);
        await waitFor(() => expect(signOut('Safari on iOS').getAttribute('aria-disabled')).toBe('true'));

        fireEvent.click(signOut('Safari on iOS'));
        fireEvent.click(others()!);

        expect(sent()).toEqual([]);
    });
});

// The API refuses the page's requests once somebody else has signed in, in another tab.
test('every request says whose devices the page shows', async () => {
    api.answer('GET', '/api/devices', { body: { devices: ALL } });
    api.answer('DELETE', '/api/devices/iphone', { status: 204 });
    api.answer('DELETE', '/api/devices', { status: 204 });
    renderAccountPage({ devices: null });
    await waitFor(() => expect(items()).toHaveLength(3));
    fireEvent.click(others()!);
    fireEvent.click(signOut('Safari on iOS'));
    await waitFor(() => expect(sent()).toHaveLength(2));

    expect(api.queries).toEqual(['reader=user-1', 'reader=user-1', 'reader=user-1']);
    await waitFor(() => expect(texts()[2]).toBe('Chrome on WindowsSigned out just now'));
});

describe('reading the list', () => {
    test('while it loads the row says so to a screen reader, and shows no error', async () => {
        api.answer('GET', '/api/devices', { body: { devices: ALL }, held: true });
        renderAccountPage({ devices: null });
        await waitFor(() => expect(api.requests).toHaveLength(1));

        expect(row('Devices').textContent).toBe('DevicesLoading your devices…');
        // account.css keeps what is below unseen by this mark: how far down it goes isn't known yet.
        expect(isLoading()).toBe(true);

        act(() => api.release());
        await waitFor(() => expect(items()).toHaveLength(3));
        expect(isLoading()).toBe(false);
    });

    test('one that didn’t show up is a row like the others, with Try Again; the rest of the page still works', async () => {
        api.answer('GET', '/api/devices', SERVER_ERROR, { ...SERVER_ERROR, held: true }, { body: { devices: ALL } });
        renderAccountPage({ devices: null });

        const alert = await devices().findByRole('alert');

        expect(alert.textContent).toBe('Your devicesDidn’t show up');
        expect(isLoading()).toBe(false);

        const tryAgain = devices().getByRole('button', { name: 'Try Again' });

        // The words stay while a try runs: the loading row never comes back.
        fireEvent.click(tryAgain);
        await waitFor(() => expect(api.requests).toHaveLength(2));
        expect(devices().getByRole('alert').textContent).toBe('Your devicesDidn’t show up');
        expect(tryAgain.getAttribute('aria-busy')).toBe('true');

        act(() => api.release());
        await waitFor(() => expect(devices().getByRole('alert').textContent).toMatch(/^Your devicesStill a no-show at .+\.$/));

        fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
        expect(screen.getByRole('textbox', { name: 'Name' })).not.toBeNull();

        fireEvent.click(devices().getByRole('button', { name: 'Try Again' }));
        await waitFor(() => expect(items()).toHaveLength(3));
        expect(devices().queryByRole('alert')).toBeNull();
    });

    // The button is busy for at least 600ms; an answer after that must keep the focus too.
    test.each([0, 700])('Try Again that works after %dms hands the focus to the list, not to the top of the page', async (delay) => {
        api.answer('GET', '/api/devices', SERVER_ERROR, { body: { devices: ALL }, held: true });
        renderAccountPage({ devices: null });

        const tryAgain = await devices().findByRole('button', { name: 'Try Again' });

        tryAgain.focus();
        fireEvent.click(tryAgain);
        await waitFor(() => expect(api.requests).toHaveLength(2));
        await act(() => new Promise((resolve) => setTimeout(resolve, delay)));
        act(() => api.release());
        await waitFor(() => expect(items()).toHaveLength(3));

        expect(document.activeElement?.textContent).toBe(firstDevice);
    });

    test('a list that comes back by itself takes the focus only from its own Try Again', async () => {
        api.answer('GET', '/api/devices', SERVER_ERROR, { body: { devices: ALL } });
        renderAccountPage({ devices: null });
        await devices().findByRole('button', { name: 'Try Again' });

        lookAway();
        await waitFor(() => expect(items()).toHaveLength(3));

        expect(document.activeElement === document.body).toBe(true);
    });

    test('offline it didn’t show up, rather than loading until the connection returns', async () => {
        api.answer('GET', '/api/devices', { networkError: true });

        const page = renderAccountPage({ devices: ALL });

        // What the app's own requests ask, and what the query cache does.
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        act(() => onlineManager.setOnline(false));

        try {
            page.leave();
            page.comeBack();

            expect((await devices().findByRole('alert')).textContent).toBe('Your devicesDidn’t show up');
        } finally {
            // Unmounted first, or the list would be read once more. The switch is shared by every test in the run.
            page.unmount();
            onlineManager.setOnline(true);
            Reflect.deleteProperty(navigator, 'onLine');
        }
    });

    test('leaving the page forgets it: coming back reads it afresh, with no "just now" from last time', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 204 });
        api.answer('GET', '/api/devices', { body: { devices: [THIS_DEVICE, WINDOWS] } });

        const page = renderAccountPage({ devices: ALL });

        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));
        page.leave();
        page.comeBack();

        await waitFor(() => expect(texts().map((text) => text?.slice(0, 7))).toEqual(['Firefox', 'Chrome ']));
    });

    test('looking at another tab and coming back leaves the signed-out rows where they are', async () => {
        api.answer('DELETE', '/api/devices/iphone', { status: 204 });
        renderAccountPage({ devices: ALL });
        fireEvent.click(signOut('Safari on iOS'));
        await waitFor(() => expect(texts()[1]).toBe('Safari on iOSSigned out just now'));

        // Past the 30 seconds after which the app's other lists are read again.
        const now = Date.now;

        Date.now = () => now() + 60_000;

        try {
            lookAway();
            await new Promise((resolve) => setTimeout(resolve, 20));
        } finally {
            Date.now = now;
        }

        expect(texts()[1]).toBe('Safari on iOSSigned out just now');
        expect(api.requests).toHaveLength(1);
    });
});
