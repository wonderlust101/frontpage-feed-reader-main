// A guest scope's key, API paths and checks: catalogue slugs and UUIDs pass, anything else is refused before it reaches a fetch.

import { describe, expect, test } from 'bun:test';
import { guestItemListPath, guestItemPath, isGuestScope, parseScopeKey, scopeKey } from '../../../src/features/guest/guest-scope';

const FEED = '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21';

describe('isGuestScope', () => {
    test('takes All Items, a catalogue category and a feed UUID', () => {
        expect(isGuestScope({ kind: 'all' })).toBe(true);
        expect(isGuestScope({ kind: 'category', id: 'world-news' })).toBe(true);
        expect(isGuestScope({ kind: 'feed', id: FEED })).toBe(true);
        expect(isGuestScope({ kind: 'feed', id: FEED.toUpperCase() })).toBe(true);
    });

    test('refuses a slug outside the catalogue and a feed id that is not a UUID', () => {
        expect(isGuestScope({ kind: 'category', id: 'knitting' })).toBe(false);
        expect(isGuestScope({ kind: 'category', id: '../world-news' })).toBe(false);
        expect(isGuestScope({ kind: 'feed', id: 'abc' })).toBe(false);
        expect(isGuestScope({ kind: 'feed', id: `${FEED}/x` })).toBe(false);
    });
});

describe('scopeKey and parseScopeKey', () => {
    test('write the compact keys', () => {
        expect(scopeKey({ kind: 'all' })).toBe('all');
        expect(scopeKey({ kind: 'category', id: 'world-news' })).toBe('c/world-news');
        expect(scopeKey({ kind: 'feed', id: FEED })).toBe(`f/${FEED}`);
    });

    test('read them back', () => {
        expect(parseScopeKey('all')).toEqual({ kind: 'all' });
        expect(parseScopeKey('c/world-news')).toEqual({ kind: 'category', id: 'world-news' });
        expect(parseScopeKey(`f/${FEED}`)).toEqual({ kind: 'feed', id: FEED });
    });

    test('refuse unknown keys', () => {
        for (const key of ['', 'All', 'c/', 'c/knitting', 'f/abc', 'x/world-news', 'c/world-news/x', '__proto__'])
            expect(parseScopeKey(key)).toBeNull();
    });
});

describe('guest API paths', () => {
    test('name the scope and the cursor', () => {
        expect(guestItemListPath({ kind: 'all' }, null)).toBe('/api/guest/items');
        expect(guestItemListPath({ kind: 'category', id: 'world-news' }, null)).toBe('/api/guest/items?category=world-news');
        expect(guestItemListPath({ kind: 'feed', id: FEED }, 'c 1')).toBe(`/api/guest/items?feed=${FEED}&cursor=c%201`);
        expect(guestItemPath({ kind: 'all' }, 'i/1')).toBe('/api/guest/items/i%2F1');
        expect(guestItemPath({ kind: 'category', id: 'science' }, 'i1')).toBe('/api/guest/items/i1?category=science');
    });
});
