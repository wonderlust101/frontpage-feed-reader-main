import { afterEach, describe, expect, test } from 'bun:test';
import { hasSessionCookie } from '../../src/lib/session-cookie';

const savedPrefix = process.env.AUTH_COOKIE_PREFIX;

function withCookie(cookie: string): Headers {
    return new Headers({ cookie });
}

// An empty prefix means Better Auth's default, the same as unset.
afterEach(() => {
    process.env.AUTH_COOKIE_PREFIX = savedPrefix ?? '';
});

describe('hasSessionCookie', () => {
    test('is false without any cookie', () => {
        expect(hasSessionCookie(new Headers())).toBe(false);
    });

    test("is true for Better Auth's default session cookie", () => {
        process.env.AUTH_COOKIE_PREFIX = '';
        expect(hasSessionCookie(withCookie('better-auth.session_token=abc'))).toBe(true);
    });

    test('counts the __Secure- variant', () => {
        process.env.AUTH_COOKIE_PREFIX = '';
        expect(hasSessionCookie(withCookie('__Secure-better-auth.session_token=abc'))).toBe(true);
    });

    test('with a prefix set, only the prefixed cookie counts', () => {
        process.env.AUTH_COOKIE_PREFIX = 'staging';
        expect(hasSessionCookie(withCookie('better-auth.session_token=abc'))).toBe(false);
        expect(hasSessionCookie(withCookie('staging.session_token=abc'))).toBe(true);
    });

    test('is false when only unrelated cookies are sent', () => {
        process.env.AUTH_COOKIE_PREFIX = '';
        expect(hasSessionCookie(withCookie('theme=dark; other=1'))).toBe(false);
    });
});
