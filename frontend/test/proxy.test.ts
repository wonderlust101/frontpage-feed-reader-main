// Which requests the proxy's cookie check runs for: reader pages, but never a prefetch, whose redirect to /sign-in Next
// would keep and replay after the reader signs in. Read from the config itself: Next's own matcher helper
// (next/experimental/testing/server) loads its server runtime, which breaks the DOM tests that run after it.

import { describe, expect, test } from 'bun:test';
import { config } from '../src/proxy';

const PREFETCH_MARKERS = [
    { type: 'header', key: 'next-router-prefetch' },
    { type: 'header', key: 'purpose', value: 'prefetch' },
];

describe('proxy matcher', () => {
    test("covers a reader's pages, and only those", () => {
        expect(config.matcher.map((entry) => entry.source)).toEqual(['/feed/:path*', '/c/:path*', '/f/:path*', '/settings/:path*', '/account/:path*']);
    });

    test('skips both kinds of prefetch on every path', () => {
        for (const entry of config.matcher)
            expect(entry.missing).toEqual(PREFETCH_MARKERS);
    });
});
