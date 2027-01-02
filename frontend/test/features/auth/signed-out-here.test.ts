// Signing out on this device without the server: the page key goes, and the reader's other tabs close their pages.

import { withDom } from '../../helpers/dom';
import { pageKeyCookie } from '@frontpage/shared';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readEmailChange, readPendingEmail, readSignInEmail, rememberEmailChange, rememberPendingEmail, rememberSignInEmail } from '../../../src/features/auth/email-storage';
import { closeReaderPages, dropPageKey, finishSignOut, useSignedOutHere } from '../../../src/features/auth/signed-out-here';
import { readBrowserCookie } from '../../../src/lib/browser-cookie';
import { stubApi, type ApiStub } from '../../helpers/api';

withDom();

const PAGE_KEY = pageKeyCookie();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    document.cookie = `${PAGE_KEY}=abc; path=/`;
});

afterEach(() => {
    act(() => closeReaderPages(false));
    document.cookie = `${PAGE_KEY}=; path=/; max-age=0`;
    api.restore();
    sessionStorage.clear();
});

describe('dropPageKey', () => {
    test('takes the key away and leaves the other cookies', () => {
        document.cookie = 'theme=dark; path=/';

        expect(dropPageKey()).toBe(true);
        expect(document.cookie).toContain('theme=dark');
        expect(readBrowserCookie(PAGE_KEY)).toBeFalsy();
    });

    test('tells the other tabs, and doesn’t close this one', async () => {
        const otherTab = new BroadcastChannel('frontpage-signed-out');
        const heard = new Promise((resolve) => {
            otherTab.onmessage = resolve;
        });
        const { result } = renderHook(useSignedOutHere);

        dropPageKey();
        await heard;
        otherTab.close();

        expect(result.current).toBe(false);
    });

    test('names the domain the API set it for: without it a browser keeps the key', () => {
        const written: string[] = [];

        Object.defineProperty(document, 'cookie', { configurable: true, get: () => '', set: (cookie: string) => written.push(cookie) });
        process.env.AUTH_COOKIE_DOMAIN = 'readfrontpage.com';

        try {
            dropPageKey();
        } finally {
            Reflect.deleteProperty(process.env, 'AUTH_COOKIE_DOMAIN');
            Reflect.deleteProperty(document, 'cookie');
        }

        expect(written).toEqual([`${PAGE_KEY}=; path=/; max-age=0; samesite=lax; domain=readfrontpage.com`]);
    });

    // A key set for another domain than this build knows can't be deleted, and the session cookie would still work.
    test('says so when the key is still there, and tells nobody', async () => {
        const otherTab = new BroadcastChannel('frontpage-signed-out');
        let isTold = false;

        otherTab.onmessage = () => {
            isTold = true;
        };
        Object.defineProperty(document, 'cookie', { configurable: true, get: () => `${PAGE_KEY}=abc`, set: () => {} });

        try {
            expect(dropPageKey()).toBe(false);
        } finally {
            Reflect.deleteProperty(document, 'cookie');
        }

        // Longer than a message takes.
        await Bun.sleep(50);
        otherTab.close();

        expect(isTold).toBe(false);
    });
});

describe('useSignedOutHere', () => {
    test('turns true when this tab closes its pages', () => {
        const { result } = renderHook(useSignedOutHere);

        expect(result.current).toBe(false);
        act(() => closeReaderPages());
        expect(result.current).toBe(true);
    });

    test('and when another tab signed out, also for a page shown later', async () => {
        const first = renderHook(useSignedOutHere);
        const otherTab = new BroadcastChannel('frontpage-signed-out');

        first.unmount();
        act(() => otherTab.postMessage(null));
        otherTab.close();

        const later = renderHook(useSignedOutHere);

        await waitFor(() => expect(later.result.current).toBe(true));
    });

    test('that also takes the addresses this tab held for the reader', async () => {
        const { result } = renderHook(useSignedOutHere);
        const otherTab = new BroadcastChannel('frontpage-signed-out');

        rememberPendingEmail('ada@example.com');
        rememberEmailChange('user-1', 'new@example.com');
        rememberSignInEmail('ada@example.com');
        otherTab.postMessage(null);
        await waitFor(() => expect(result.current).toBe(true));
        otherTab.close();

        expect([readPendingEmail(), readEmailChange('user-1'), readSignInEmail()]).toEqual([null, null, null]);
    });

    // The server had it as a guest's page all the same: another load would end here again, and again.
    test('a page key that was there as the page loaded is no new sign-in', async () => {
        const { hasSignedInSince } = (await import('../../../src/features/auth/signed-out-here?key-at-load' as string)) as typeof import('../../../src/features/auth/signed-out-here');

        expect(readBrowserCookie(PAGE_KEY)).toBe('abc');
        expect(hasSignedInSince()).toBe(false);
    });

    // A copy of its own, as a tab just opened has: the shared one listens since an earlier test.
    test('a page that shows is enough to hear it', async () => {
        const fresh = '../../../src/features/auth/signed-out-here?just-opened';
        const { useSignedOutHere: useFresh, closeReaderPages: reset } = (await import(fresh)) as typeof import('../../../src/features/auth/signed-out-here');
        const { result } = renderHook(useFresh);
        const otherTab = new BroadcastChannel('frontpage-signed-out');

        act(() => otherTab.postMessage(null));
        await waitFor(() => expect(result.current).toBe(true));
        otherTab.close();
        act(() => reset(false));
    });

    // Back to a page the browser had put away whole: no message reaches it there.
    test.each([
        ['closes without a page key', '', true],
        ['stays open with one', 'abc', false],
    ])('a page brought back by the browser %s', (_what, key, isClosed) => {
        const { result } = renderHook(useSignedOutHere);

        document.cookie = `${PAGE_KEY}=${key}; path=/`;
        act(() => void window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })));

        expect(result.current).toBe(isClosed);
    });
});

describe('finishSignOut', () => {
    test.each([
        ['has the server end the session', { body: { success: true } }, true],
        ['counts a failing server as reached', { status: 500 }, true],
        ['says when nothing answered', { networkError: true }, false],
    ])('%s', async (_what, answer, isReached) => {
        api.answer('POST', '/api/auth/sign-out', answer);
        dropPageKey();

        expect(await finishSignOut()).toBe(isReached);
        expect(api.requests.map(({ path }) => path)).toEqual(['/api/auth/sign-out']);
    });

    test('leaves a session alone that somebody has started since', async () => {
        expect(await finishSignOut()).toBe(true);
        expect(api.requests).toEqual([]);
    });
});
