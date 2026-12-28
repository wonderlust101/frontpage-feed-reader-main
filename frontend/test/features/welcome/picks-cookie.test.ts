// The cookie that keeps the welcome's picks: it round-trips, belongs to one reader, drops what the catalogue doesn't have,
// and stays under a cookie's 4 KB with every feed changed.

import { describe, expect, test } from 'bun:test';
import { slugify } from '@frontpage/shared';
import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';
import { NO_PICKS, type Picks } from '../../../src/features/welcome/picks';
import { clearPicks, PICKS_COOKIE, readPicks, writePicks } from '../../../src/features/welcome/picks-cookie';

const SAM = 'k3JxT9vQmZ2LrW8nYb5HdPfC7sGaE1uR';

const PICKS: Picks = { moods: ['get-nerdy', 'feed-me'], on: ['nasa', 'wired'], out: ['bon-appetit'], off: ['programming'] };

// Every feed the other way round: the three that start on turned off, the others on.
const slugsWhere = (test: (rank: number) => boolean) =>
    CATALOGUE.flatMap((category) => category.feeds.filter((feed) => test(feed.rank)).map((feed) => slugify(feed.title, 'feed')));

const EVERYTHING: Picks = {
    moods: MOODS.map((mood) => mood.id),
    on: slugsWhere((rank) => rank > 3),
    out: slugsWhere((rank) => rank <= 3),
    off: CATALOGUE.map((category) => category.id),
};

// The cookie's value as next/headers gives it: without its name and attributes, decoded.
function valueOf(cookie: string): string {
    return decodeURIComponent(cookie.slice(PICKS_COOKIE.length + 1, cookie.indexOf(';')));
}

describe('writePicks', () => {
    test('writes the picks for the whole site, kept for 30 days', () => {
        expect(writePicks(PICKS, SAM)).toBe(
            `frontpage-welcome-picks=${SAM}:get-nerdy.feed-me:nasa.wired:bon-appetit:programming; path=/; max-age=2592000; samesite=lax`,
        );
    });

    test('is Secure on https, and so is what ends it', () => {
        const happyDom = (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM;

        happyDom.setURL('https://readfrontpage.com/welcome');

        try {
            expect(writePicks(PICKS, SAM)).toEndWith('; samesite=lax; secure');
            expect(clearPicks()).toEndWith('; samesite=lax; secure');
        } finally {
            happyDom.setURL('http://localhost:3000/feed');
        }
    });

    test('fits in 4 KB with all 97 feeds changed', () => {
        const cookie = writePicks(EVERYTHING, SAM);

        expect(EVERYTHING.on.length + EVERYTHING.out.length).toBe(97);
        expect(Buffer.byteLength(cookie)).toBeLessThan(4096);
        expect(readPicks(valueOf(cookie), SAM)).toEqual(EVERYTHING);
    });
});

describe('readPicks', () => {
    test('gives back what was written, the moods in the order they were picked', () => {
        for (const picks of [PICKS, NO_PICKS])
            expect(readPicks(valueOf(writePicks(picks, SAM)), SAM)).toEqual(picks);
    });

    test('gives another reader in this browser no picks', () => {
        const value = valueOf(writePicks(PICKS, SAM));

        expect(readPicks(value, 'another-reader')).toEqual(NO_PICKS);
        expect(readPicks(value, SAM.slice(0, -1))).toEqual(NO_PICKS);
    });

    test.each([
        ['no cookie', undefined],
        ['an empty one', ''],
        ['only the reader', SAM],
        ['a missing part', `${SAM}:feed-me:nasa:wired`],
        ['a part too many', `${SAM}:feed-me:nasa:wired:science:science`],
        ['JSON', `${SAM}:{"moods":["feed-me"]}`],
    ])('gives no picks for %s', (_, value) => {
        expect(readPicks(value, SAM)).toEqual(NO_PICKS);
    });

    test('drops unknown moods, categories and feeds, and keeps the rest once', () => {
        const value = `${SAM}:knitting.feed-me.__proto__.feed-me:nasa.NASA.${'x'.repeat(10_000)}..nasa:wired.toString:science.knitting`;

        expect(readPicks(value, SAM)).toEqual({ moods: ['feed-me'], on: ['nasa'], out: ['wired'], off: ['science'] });
    });
});

describe('clearPicks', () => {
    test('ends the cookie at once, on the path it was written for', () => {
        expect(clearPicks()).toBe('frontpage-welcome-picks=; path=/; max-age=0; samesite=lax');
    });
});
