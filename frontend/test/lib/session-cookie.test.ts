import { afterEach, describe, expect, test } from 'bun:test';
import { hasSessionCookie, hasSignInCookies } from '../../src/lib/session-cookie';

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

// What the landing page goes by: a reader who signed out offline left the session cookie behind.
describe('hasSignInCookies', () => {
    test.each([
        ['both', 'better-auth.session_token=abc; frontpage-page-key=k', true],
        ['both, on https', 'frontpage-page-key=k; __Secure-better-auth.session_token=abc', true],
        ['the session cookie alone', 'better-auth.session_token=abc', false],
        ['an emptied page key', 'better-auth.session_token=abc; frontpage-page-key=', false],
        ['the page key alone', 'frontpage-page-key=k', false],
    ])('with %s', (_which, cookie, isSignedIn) => {
        process.env.AUTH_COOKIE_PREFIX = '';
        expect(hasSignInCookies(withCookie(cookie))).toBe(isSignedIn);
    });

    test('staging goes by its own two', () => {
        process.env.AUTH_COOKIE_PREFIX = 'frontpage-staging';
        expect(hasSignInCookies(withCookie('frontpage-staging.session_token=abc; frontpage-page-key=k'))).toBe(false);
        expect(hasSignInCookies(withCookie('frontpage-staging.session_token=abc; frontpage-staging-page-key=k'))).toBe(true);
    });
});
