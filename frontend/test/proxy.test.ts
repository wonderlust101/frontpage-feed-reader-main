// Which requests the proxy's cookie check runs for: Settings, Discover and the welcome (guests read the rest), but never a
// prefetch, whose redirect to /sign-in Next would keep and replay after the reader signs in. Read from the config itself:
// Next's own matcher helper (next/experimental/testing/server) loads its server runtime, which breaks later DOM tests.

import { describe, expect, test } from 'bun:test';
import { config, proxy } from '../src/proxy';

const PREFETCH_MARKERS = [
    { type: 'header', key: 'next-router-prefetch' },
    { type: 'header', key: 'purpose', value: 'prefetch' },
];

describe('proxy matcher', () => {
    // `:path*` matches zero segments too, so '/settings/:path*' covers /settings itself.
    test('covers Settings, Discover and the welcome and nothing else', () => {
        expect(config.matcher.map((entry) => entry.source)).toEqual(['/settings/:path*', '/discover/:path*', '/welcome']);
    });

    test('skips both kinds of prefetch on every path', () => {
        for (const entry of config.matcher)
            expect(entry.missing).toEqual(PREFETCH_MARKERS);
    });
});

describe('proxy', () => {
    function ask(path: string, cookie?: string) {
        const nextUrl = new URL(path, 'http://localhost:3000');

        return proxy({ headers: new Headers(cookie ? { cookie } : {}), nextUrl, url: nextUrl.href } as never).headers.get('location');
    }

    test('sends a visitor to Sign In, and back to where they were going, its query too', () => {
        expect(ask('/settings/account?open=password')).toBe('http://localhost:3000/sign-in?next=%2Fsettings%2Faccount%3Fopen%3Dpassword');
    });

    test('lets a reader through', () => {
        expect(ask('/settings', 'better-auth.session_token=abc')).toBeNull();
    });
});
