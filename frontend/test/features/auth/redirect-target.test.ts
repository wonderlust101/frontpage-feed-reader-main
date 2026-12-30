// safeNextPath: same-site paths pass through; anything a browser would read as another site falls back to /feed.

import { describe, expect, test } from 'bun:test';
import { safeNextPath } from '../../../src/features/auth/redirect-target';
import { READER_HOME } from '../../../src/lib/routes';

describe('safeNextPath', () => {
    test('keeps a same-site path with its query and hash', () => {
        expect(safeNextPath('/all?x=1#top')).toBe('/all?x=1#top');
        expect(safeNextPath('/settings/account')).toBe('/settings/account');
    });

    test('falls back when next is missing or empty', () => {
        expect(safeNextPath(null)).toBe(READER_HOME);
        expect(safeNextPath(undefined)).toBe(READER_HOME);
        expect(safeNextPath('')).toBe(READER_HOME);
    });

    test.each(['//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', 'https://evil.com', 'javascript:alert(1)', 'user', ' /feed'])(
        'rejects %p',
        (next) => {
            expect(safeNextPath(next)).toBe(READER_HOME);
        },
    );

    test('an address no browser can read leads home too', () => {
        expect(safeNextPath('//[')).toBe(READER_HOME);
    });

    // The parser folds dot-segments, so these become "//evil.com", which a browser loads as another site.
    test.each(['/.//evil.com', '/%2e//evil.com', '/a/..//evil.com', '/./\\evil.com'])('rejects %p, which folds into //', (next) => {
        expect(safeNextPath(next)).toBe(READER_HOME);
    });
});
