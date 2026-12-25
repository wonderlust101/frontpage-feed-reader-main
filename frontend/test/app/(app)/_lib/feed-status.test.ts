// feedStatus: the pill, headline and plain-English copy for a feed that is failing, dead or quiet; null when it is fine.

import type { FeedErrorCode, Subscription } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { feedStatus, healthLine, needsAttention, retryWaitMessage } from '../../../../src/app/(app)/_lib/feed-status';
import { subscription } from '../../../helpers/reader';

type Row = [string, FeedErrorCode, number | null, boolean, 'failing' | 'address', string, string | undefined, RegExp];

// `highlight` marks a problem that may pass by itself.
const ROWS: Row[] = [
    ['timeout', 'timeout', null, true, 'failing', 'This Site Isn’t Answering', 'Isn’t Answering', /keep knocking/],
    ['network', 'network', null, true, 'failing', 'This Site Isn’t Answering', 'Isn’t Answering', /keep knocking/],
    ['http_5xx', 'http_5xx', 503, true, 'failing', 'This Site Is Having Problems', 'Is Having Problems', /tripped over its own feed/],
    ['404', 'http_4xx', 404, false, 'address', 'This Feed Needs a New Address', undefined, /won’t fix itself/],
    ['410', 'http_4xx', 410, false, 'address', 'This Feed Needs a New Address', undefined, /won’t fix itself/],
    ['401', 'http_4xx', 401, false, 'failing', 'This Feed Is Private Now', undefined, /don’t have a key/],
    ['403', 'http_4xx', 403, false, 'failing', 'This Feed Is Private Now', undefined, /don’t have a key/],
    ['429', 'http_4xx', 429, true, 'failing', 'We Checked This Site Too Often', 'Too Often', /asked us to slow down/],
    ['other 4xx', 'http_4xx', 400, false, 'failing', 'This Site Won’t Share This Feed', undefined, /asked nicely/],
    ['not_a_feed', 'not_a_feed', null, false, 'address', 'This Feed Needs a New Address', undefined, /won’t fix itself/],
    ['parse_error', 'parse_error', null, true, 'failing', 'We Can’t Read This Feed', 'Can’t Read This Feed', /scrambled/],
    ['too_large', 'too_large', null, false, 'failing', 'This Feed Is Too Big to Load', undefined, /smaller one/],
    ['blocked_url', 'blocked_url', null, false, 'failing', 'We Can’t Open This Address', undefined, /keep your account safe/],
    ['invalid_url', 'invalid_url', null, false, 'address', 'This Address Doesn’t Work', undefined, /typo/],
];

function feed(health: Subscription['health'], error: { code: FeedErrorCode; status: number | null; retryable: boolean } | null) {
    return {
        ...subscription('s', 'f', 'Secret Title', null),
        health,
        lastError: error && { code: error.code, message: 'm', upstreamStatus: error.status, retryable: error.retryable },
    };
}

const error = ([, code, status, retryable]: Row) => ({ code, status, retryable });

describe('feedStatus', () => {
    test('an active feed has no status', () => {
        expect(feedStatus(feed('active', null))).toBeNull();
    });

    for (const row of ROWS) {
        const [label, code, , retryable, kind, headline, highlight, line] = row;

        test(`${label}: its own headline and line, and the button that can help`, () => {
            const status = feedStatus(feed('error', error(row)));

            expect(status).toMatchObject({
                kind,
                pill: kind === 'address' ? 'Address broken' : "Can't reach",
                headline,
                primary: retryable ? 'retry' : 'add-new-address',
                offersRetry: retryable,
                offersNewAddress: !retryable,
            });
            expect(status?.label).toBe(kind === 'address' ? 'Address Broken' : ['timeout', 'network'].includes(code) ? 'Can’t Reach' : 'Didn’t Load');
            expect(status?.line).toMatch(line);
            expect(status?.highlight).toBe(highlight);
            // The card cuts the headline there to mark it.
            expect(headline.endsWith(highlight ?? '')).toBe(true);
        });

        test(`dead after ${label}: looks for a new address, and keeps the cause`, () => {
            const cause = feedStatus(feed('error', error(row)))?.what;
            const status = feedStatus(feed('dead', error(row)));

            expect(status).toMatchObject({
                kind: 'dead',
                pill: 'Stopped working',
                headline: 'This Feed Stopped Working',
                what: `We have tried to get this feed for more than a week. ${cause}`,
                primary: 'add-new-address',
                offersRetry: retryable,
                offersNewAddress: true,
            });
            expect(status?.highlight).toBeUndefined();
        });
    }

    // A site that can't be found at all: it may still come back, and it may have moved.
    test('a passing problem the server calls permanent still offers a check, with a new address beside it', () => {
        expect(feedStatus(feed('error', { code: 'network', status: null, retryable: false }))).toMatchObject({ primary: 'retry', offersRetry: true, offersNewAddress: true });
    });

    // A problem only a new address fixes, which the server still lets the reader check again.
    test('a retryable private feed leads with a check, with a new address beside it', () => {
        expect(feedStatus(feed('error', { code: 'http_4xx', status: 403, retryable: true }))).toMatchObject({ primary: 'retry', offersNewAddress: true });
    });

    test('an error feed with no last error reads as a site that isn’t answering', () => {
        expect(feedStatus(feed('error', null))).toMatchObject({ kind: 'failing', headline: 'This Site Isn’t Answering' });
        expect(feedStatus(feed('dead', null))).toMatchObject({ kind: 'dead', offersRetry: false });
    });

    test('needsAttention is true for error and dead, false for stale and active', () => {
        expect(needsAttention(feed('error', null))).toBe(true);
        expect(needsAttention(feed('dead', null))).toBe(true);
        expect(needsAttention(feed('stale', null))).toBe(false);
        expect(needsAttention(feed('active', null))).toBe(false);
    });

    test('a stale feed has a pill and copy but no headline', () => {
        expect(feedStatus(feed('stale', null))).toEqual({
            kind: 'stale',
            pill: 'Quiet lately',
            label: 'Quiet Lately',
            headline: '',
            what: "The feed works; the site just hasn't posted anything new for a while. We'll keep checking.",
            line: '',
            primary: 'add-new-address',
            offersRetry: false,
            offersNewAddress: false,
        });
    });

    test('the copy has no title, or backend words', () => {
        const all = [
            ...ROWS.flatMap((row) => [feedStatus(feed('error', error(row))), feedStatus(feed('dead', error(row)))]),
            ...ROWS.map((row) => feedStatus(feed('error', { ...error(row), retryable: false }))),
            feedStatus(feed('stale', null)),
        ];

        const texts = [...all.flatMap((status) => [status?.headline, status?.line, status?.what]), retryWaitMessage('limit'), retryWaitMessage('busy')];

        for (const text of texts) {
            expect(text).not.toContain('Secret Title');
            expect(text).not.toMatch(/\d{3}|server|http|request|url|error code/i);
        }
    });
});

// A row's quiet line: when it was last checked, or the problem and when it last worked (FR-25).
describe('healthLine', () => {
    const at = { ...subscription('s', 'f', 'Feed', null), lastFetchedAt: '2026-12-15T10:00:00.000Z', lastSuccessAt: '2026-12-12T10:00:00.000Z' };

    test('a working feed says when it was checked', () => {
        expect(healthLine(at)).toEqual({ kind: 'checked', checkedAt: '2026-12-15T10:00:00.000Z' });
    });

    test('a feed never fetched yet has no check time', () => {
        expect(healthLine({ ...at, lastFetchedAt: null })).toEqual({ kind: 'checked', checkedAt: null });
    });

    test('a failing feed gives its pill and when it last worked', () => {
        expect(healthLine(feedWith('error', { code: 'http_5xx', status: 500, retryable: true }, at))).toEqual({ kind: 'problem', mark: 'failing', pill: "Can't reach", lastWorkedAt: '2026-12-12T10:00:00.000Z' });
    });

    test('a broken address says so', () => {
        expect(healthLine(feedWith('error', { code: 'not_a_feed', status: null, retryable: false }, at))).toMatchObject({ kind: 'problem', pill: 'Address broken' });
    });

    // A quiet feed works: it says when it was checked, not a "last worked" that reads as minutes ago.
    test('a quiet feed says so, then when it was checked', () => {
        expect(healthLine({ ...at, health: 'stale' })).toEqual({ kind: 'quiet', pill: 'Quiet lately', checkedAt: '2026-12-15T10:00:00.000Z' });
    });

    test('a feed that stopped working takes the dead mark', () => {
        expect(healthLine(feedWith('dead', { code: 'http_5xx', status: 500, retryable: true }, at))).toMatchObject({ kind: 'problem', mark: 'dead', pill: 'Stopped working' });
    });

    test('a feed that never worked has no last-worked time', () => {
        expect(healthLine({ ...feedWith('error', { code: 'http_5xx', status: 500, retryable: true }, at), lastSuccessAt: null })).toMatchObject({ lastWorkedAt: null });
    });
});

function feedWith(health: Subscription['health'], error: { code: FeedErrorCode; status: number | null; retryable: boolean }, base: Subscription): Subscription {
    return { ...base, ...feed(health, error), lastFetchedAt: base.lastFetchedAt, lastSuccessAt: base.lastSuccessAt };
}
