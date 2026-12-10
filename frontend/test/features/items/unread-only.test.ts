// The "Unread" filter's cookie and its own cache entry.

import { afterEach, describe, expect, test } from 'bun:test';
import { itemsKey } from '../../../src/features/items/items-query';
import { parseUnreadOnly, readUnreadOnlyCookie, unreadOnlyCookie } from '../../../src/features/items/unread-only';

afterEach(() => {
    document.cookie = 'frontpage-unread-only=; max-age=0; path=/';
});

describe('the Unread filter', () => {
    test('only "1" turns it on; a missing or edited cookie leaves it off', () => {
        expect(parseUnreadOnly('1')).toBe(true);
        expect(parseUnreadOnly('0')).toBe(false);
        expect(parseUnreadOnly(undefined)).toBe(false);
        expect(parseUnreadOnly('yes')).toBe(false);
    });

    test('the cookie written is the one read back', () => {
        document.cookie = unreadOnlyCookie(true);
        expect(readUnreadOnlyCookie()).toBe(true);

        document.cookie = unreadOnlyCookie(false);
        expect(readUnreadOnlyCookie()).toBe(false);
    });

    test("the filtered list is cached apart, under the full list's key", () => {
        expect(itemsKey({ kind: 'feed', id: 'f1' }, true)).toEqual([...itemsKey({ kind: 'feed', id: 'f1' }), 'unread']);
        expect(itemsKey({ kind: 'all' })).toEqual(['items', 'all']);
    });
});
