import { describe, expect, test } from 'bun:test';
import { isWebUrl, siteHost } from '../../src/lib/web-url';

describe('isWebUrl', () => {
    test.each(['https://a.example', 'HTTP://a.example'])('%s is a web address', (url) => {
        expect(isWebUrl(url)).toBe(true);
    });

    test.each(['javascript:alert(1)', 'data:text/html,x', '//evil.example', '', null, undefined])('%p is not', (url) => {
        expect(isWebUrl(url)).toBe(false);
    });
});

describe('siteHost', () => {
    test.each([
        ['https://www.cockroachlabs.com/blog/v26', 'cockroachlabs.com'],
        ['https://news.ycombinator.com/item?id=1', 'news.ycombinator.com'],
        ['https://', null],
        ['http://exa mple.com', null],
    ])('%s → %p', (url, expected) => {
        expect(siteHost(url)).toBe(expected);
    });

    // URL.parse came in Chrome 126 and Safari 18; the app supports Chrome 117 and Safari 17.4.
    test('works where URL.parse is missing', () => {
        // Shadowed, then put back as it was: the test DOM's URL may own parse or inherit it.
        const own = Object.getOwnPropertyDescriptor(URL, 'parse');

        Object.defineProperty(URL, 'parse', { value: undefined, configurable: true, writable: true });

        try {
            expect(siteHost('https://www.cockroachlabs.com/')).toBe('cockroachlabs.com');
        } finally {
            if (own)
                Object.defineProperty(URL, 'parse', own);
            else
                Reflect.deleteProperty(URL, 'parse');
        }
    });
});
