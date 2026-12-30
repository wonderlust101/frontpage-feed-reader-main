// The one place that writes and reads this site's cookies in the browser: their flags, and a value as it was written.

import { afterEach, describe, expect, test } from 'bun:test';
import { readBrowserCookie, siteCookie } from '../../src/lib/browser-cookie';

const happyDom = (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM;

afterEach(() => {
    happyDom.setURL('http://localhost:3000/feed');

    for (const name of ['test-note', 'test-long-name'])
        document.cookie = `${name}=; max-age=0; path=/`;
});

describe('siteCookie', () => {
    test('keeps a value for a year, for the whole site', () => {
        expect(siteCookie('test-note', 'a|b')).toBe('test-note=a|b; path=/; max-age=31536000; samesite=lax');
    });

    test('takes another age, 0 to end it', () => {
        expect(siteCookie('test-note', '', 0)).toBe('test-note=; path=/; max-age=0; samesite=lax');
    });

    test('is Secure on https', () => {
        happyDom.setURL('https://readfrontpage.com/feed');

        expect(siteCookie('test-note', '1')).toEndWith('; samesite=lax; secure');
    });
});

describe('readBrowserCookie', () => {
    test('gives the value as written, and undefined when there is none', () => {
        document.cookie = siteCookie('test-note', 'a%20b=c');

        expect(readBrowserCookie('test-note')).toBe('a%20b=c');
        expect(readBrowserCookie('test-other')).toBeUndefined();
    });

    test('is not taken in by a longer name that starts the same', () => {
        document.cookie = siteCookie('test-long-name', '2');

        expect(readBrowserCookie('test-long')).toBeUndefined();
    });
});
