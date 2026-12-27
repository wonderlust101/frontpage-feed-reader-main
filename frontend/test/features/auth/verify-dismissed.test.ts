// The verify-email reminder's cookie: whose dismissal it holds, on the server and in the browser.

import { afterEach, describe, expect, test } from 'bun:test';
import { RequestCookies } from 'next/dist/compiled/@edge-runtime/cookies';
import { forgetVerifyDismissed, isVerifyDismissedInBrowser, parseVerifyDismissed, VERIFY_DISMISSED_COOKIE, verifyDismissedCookie } from '../../../src/features/auth/verify-dismissed';

afterEach(() => {
    document.cookie = 'frontpage-verify-dismissed=; max-age=0; path=/';
});

describe('the dismissed verify-email reminder', () => {
    test('is dismissed only for the reader whose id the cookie holds', () => {
        expect(parseVerifyDismissed('reader-a', 'reader-a')).toBe(true);
        expect(parseVerifyDismissed('reader-a', 'reader-b')).toBe(false);
        expect(parseVerifyDismissed('', 'reader-a')).toBe(false);
        expect(parseVerifyDismissed(undefined, 'reader-a')).toBe(false);
    });

    test('a broken cookie is not a dismissal, and never throws', () => {
        for (const raw of ['%zz', '%25zz']) {
            const value = new RequestCookies(new Headers({ cookie: `${VERIFY_DISMISSED_COOKIE}=${raw}` })).get(VERIFY_DISMISSED_COOKIE)?.value;

            expect(parseVerifyDismissed(value, 'reader-a')).toBe(false);
        }
    });

    test('the cookie written is the one read back, and a second reader takes it over', () => {
        document.cookie = verifyDismissedCookie('reader-a');
        expect(isVerifyDismissedInBrowser('reader-a')).toBe(true);
        expect(isVerifyDismissedInBrowser('reader-b')).toBe(false);

        document.cookie = verifyDismissedCookie('reader-b');
        expect(isVerifyDismissedInBrowser('reader-a')).toBe(false);
    });

    test('is forgotten for that reader, and another reader’s stays', async () => {
        document.cookie = verifyDismissedCookie('reader-a');
        forgetVerifyDismissed('reader-b');
        expect(isVerifyDismissedInBrowser('reader-a')).toBe(true);

        forgetVerifyDismissed('reader-a');
        // happy-dom drops a cookie that is over only from the next millisecond.
        await Bun.sleep(2);
        expect(document.cookie).not.toContain(VERIFY_DISMISSED_COOKIE);
    });

    test('an id cannot add cookie attributes, and is kept a year for the whole site', () => {
        expect(verifyDismissedCookie('a; domain=evil')).toBe('frontpage-verify-dismissed=a%3B%20domain%3Devil; path=/; max-age=31536000; samesite=lax');
    });
});
