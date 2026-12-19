// The guest's page layouts cookie: the compact form, at most 60 entries with the oldest dropped first, and a parse that
// keeps only known pages and layouts; the browser reads back what it wrote.

import { describe, expect, test } from 'bun:test';
import { GUEST_LAYOUTS_COOKIE, guestLayoutsCookie, parseGuestLayouts, readGuestLayouts, withGuestLayout, withoutGuestLayout, type GuestLayouts } from '../../../src/features/guest/guest-layouts';

const FEED = '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21';

// The cookie's value, without its name and attributes.
function valueOf(cookie: string): string {
    return cookie.slice(GUEST_LAYOUTS_COOKIE.length + 1, cookie.indexOf(';'));
}

function feedId(n: number): string {
    return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

describe('parseGuestLayouts', () => {
    test('reads the compact form, oldest first', () => {
        expect([...parseGuestLayouts(`all:c,c/world-news:m,f/${FEED}:l`)]).toEqual([['all', 'cards'], ['c/world-news', 'media'], [`f/${FEED}`, 'list']]);
    });

    test('is empty with no cookie or an empty one', () => {
        expect(parseGuestLayouts(undefined).size).toBe(0);
        expect(parseGuestLayouts('').size).toBe(0);
    });

    test('drops unknown pages, unknown layouts and broken entries', () => {
        const value = `all:x,c/knitting:m,f/abc:c,c/science,c/design:m:l,:m,${'x'.repeat(50)},c/world-news:c,__proto__:m`;

        expect([...parseGuestLayouts(value)]).toEqual([['c/world-news', 'cards']]);
    });

    test('a page named twice keeps its last layout, as the newest', () => {
        expect([...parseGuestLayouts('all:c,c/science:m,all:l')]).toEqual([['c/science', 'media'], ['all', 'list']]);
    });
});

describe('withGuestLayout', () => {
    test('sets a layout as the newest entry without changing the map it was given', () => {
        const before = parseGuestLayouts('all:c,c/science:m');
        const after = withGuestLayout(before, { kind: 'all' }, 'media');

        expect([...after]).toEqual([['c/science', 'media'], ['all', 'media']]);
        expect([...before]).toEqual([['all', 'cards'], ['c/science', 'media']]);
    });
});

describe('guestLayoutsCookie', () => {
    test('writes the compact form for the whole site, kept for a year', () => {
        const layouts = withGuestLayout(withGuestLayout(new Map(), { kind: 'all' }, 'cards'), { kind: 'feed', id: FEED }, 'list');

        expect(guestLayoutsCookie(layouts)).toBe(`frontpage-guest-layouts=all:c,f/${FEED}:l; path=/; max-age=31536000; samesite=lax`);
    });

    test('is Secure on https, so it never goes over plain http', () => {
        const happyDom = (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM;

        happyDom.setURL('https://readfrontpage.com/feed');

        try {
            expect(guestLayoutsCookie(new Map())).toEndWith('; samesite=lax; secure');
        } finally {
            happyDom.setURL('http://localhost:3000/feed');
        }
    });

    test('round-trips through the parse', () => {
        const layouts = parseGuestLayouts(`all:c,c/world-news:m,f/${FEED}:l`);

        expect(parseGuestLayouts(valueOf(guestLayoutsCookie(layouts)))).toEqual(layouts);
    });

    test('keeps the newest 60 entries, the oldest out first, under 4 KB', () => {
        let layouts: GuestLayouts = new Map();

        for (let n = 1; n <= 61; n++)
            layouts = withGuestLayout(layouts, { kind: 'feed', id: feedId(n) }, 'media');

        const cookie = guestLayoutsCookie(layouts);
        const kept = [...parseGuestLayouts(valueOf(cookie)).keys()];

        expect(kept.length).toBe(60);
        expect(kept[0]).toBe(`f/${feedId(2)}`);
        expect(kept.at(-1)).toBe(`f/${feedId(61)}`);
        expect(cookie.length).toBeLessThan(4096);
    });
});

describe('readGuestLayouts', () => {
    test('reads back the cookie written, and a page taken back follows its parent again', () => {
        document.cookie = guestLayoutsCookie(parseGuestLayouts(`all:c,f/${FEED}:l`));

        expect(readGuestLayouts()).toEqual(parseGuestLayouts(`all:c,f/${FEED}:l`));
        expect([...withoutGuestLayout(readGuestLayouts(), { kind: 'feed', id: FEED })]).toEqual([['all', 'cards']]);

        document.cookie = `${GUEST_LAYOUTS_COOKIE}=; path=/; max-age=0`;
    });
});
