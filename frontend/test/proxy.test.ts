// Which requests the proxy's cookie check runs for: Settings, Discover and the welcome (guests read the rest), but never a
// prefetch, whose redirect to /sign-in Next would keep and replay after the reader signs in. Read from the config itself:
// Next's own matcher helper (next/experimental/testing/server) loads its server runtime, which breaks later DOM tests.

import { describe, expect, test } from 'bun:test';
import { config } from '../src/proxy';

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
