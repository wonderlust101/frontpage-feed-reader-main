// The cookie that keeps the welcome's picks: it round-trips, belongs to one reader, drops what the catalogue doesn't have,
// and stays under a cookie's 4 KB with every feed changed.

import { describe, expect, test } from 'bun:test';
import { slugify } from '@frontpage/shared';
import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';
import { NO_PICKS, type Picks } from '../../../src/features/welcome/picks';
import { clearPicks, PICKS_COOKIE, readPicks, writePicks } from '../../../src/features/welcome/picks-cookie';

const SAM = 'k3JxT9vQmZ2LrW8nYb5HdPfC7sGaE1uR';

const PICKS: Picks = { moods: ['get-nerdy', 'feed-me'], changed: ['the-verge', 'bon-appetit'], off: ['programming'] };

const EVERYTHING: Picks = {
    moods: MOODS.map((mood) => mood.id),
    changed: CATALOGUE.flatMap((category) => category.feeds.map((feed) => slugify(feed.title, 'feed'))),
    off: CATALOGUE.map((category) => category.id),
};

// The cookie's value as next/headers gives it: without its name and attributes, decoded.
function valueOf(cookie: string): string {
    return decodeURIComponent(cookie.slice(PICKS_COOKIE.length + 1, cookie.indexOf(';')));
}

describe('writePicks', () => {
    test('writes the picks for the whole site, kept for 30 days', () => {
        expect(writePicks(PICKS, SAM)).toBe(
            `frontpage-welcome-picks=${SAM}:get-nerdy.feed-me:programming:the-verge.bon-appetit; path=/; max-age=2592000; samesite=lax`,
        );
    });

    test('fits in 4 KB with all 97 feeds changed', () => {
        const cookie = writePicks(EVERYTHING, SAM);

        expect(EVERYTHING.changed).toHaveLength(97);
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
        ['a missing part', `${SAM}:feed-me:science`],
        ['a part too many', `${SAM}:feed-me:science:nasa:nasa`],
        ['JSON', `${SAM}:{"moods":["feed-me"]}`],
    ])('gives no picks for %s', (_, value) => {
        expect(readPicks(value, SAM)).toEqual(NO_PICKS);
    });

    test('drops unknown moods, categories and feeds, and keeps the rest once', () => {
        const value = `${SAM}:knitting.feed-me.__proto__.feed-me:science.toString:nasa.NASA.${'x'.repeat(10_000)}..nasa`;

        expect(readPicks(value, SAM)).toEqual({ moods: ['feed-me'], changed: ['nasa'], off: ['science'] });
    });
});

describe('clearPicks', () => {
    test('ends the cookie at once, on the path it was written for', () => {
        expect(clearPicks()).toBe('frontpage-welcome-picks=; path=/; max-age=0; samesite=lax');
    });
});
