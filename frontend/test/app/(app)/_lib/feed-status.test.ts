// feedStatus: the pill, headline and plain-English copy for a feed that is failing, dead or quiet; null when it is fine.

import type { FeedErrorCode, Subscription } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { feedStatus, healthLine, needsAttention, retryWaitMessage } from '../../../../src/app/(app)/_lib/feed-status';
import { subscription } from '../../../helpers/reader';

const RETRY = "We'll keep checking the feed for you, or you can try now.";
const FIX_SOON = "The site needs to fix this, and it's usually fixed soon.";
const NO_RETRY = "We'll keep checking. If it doesn't come back, use Add new address to find the feed again.";
const NEW_ADDRESS = "Use Add new address and give us the site's address. We'll look for its feed. Then unsubscribe from this one.";
const DEAD_RETRY = 'This may not fix itself. Try once more, or use Add new address to find the feed again. Then unsubscribe from this one.';
const DEAD_NO_RETRY = 'This may not fix itself. Use Add new address to find the feed again. Then unsubscribe from this one.';

type Row = [string, FeedErrorCode, number | null, boolean, 'failing' | 'address', string, string, string];

const ROWS: Row[] = [
    ['timeout', 'timeout', null, true, 'failing', 'Can\'t reach', 'The site took too long to send us its feed.', `The site may be slow right now. ${RETRY}`],
    ['network', 'network', null, true, 'failing', 'Can\'t reach', "We couldn't reach the site at all.", `The site may be offline for a short time. ${RETRY}`],
    ['http_5xx', 'http_5xx', 503, true, 'failing', 'Can\'t reach', "The site has a problem, so it couldn't send its feed.", `${FIX_SOON} ${RETRY}`],
    ['404', 'http_4xx', 404, false, 'address', 'Address broken', "The site moved or removed this feed, so the feed's address doesn't work anymore.", `This won't fix itself. ${NEW_ADDRESS}`],
    ['410', 'http_4xx', 410, false, 'address', 'Address broken', "The site moved or removed this feed, so the feed's address doesn't work anymore.", `This won't fix itself. ${NEW_ADDRESS}`],
    ['401', 'http_4xx', 401, false, 'failing', 'Can\'t reach', "The site made this feed private, so it won't send it to us.", "We can't sign in to the site for you. If the site has a public feed, add it as a new feed, then unsubscribe from this one."],
    ['403', 'http_4xx', 403, false, 'failing', 'Can\'t reach', "The site made this feed private, so it won't send it to us.", "We can't sign in to the site for you. If the site has a public feed, add it as a new feed, then unsubscribe from this one."],
    ['429', 'http_4xx', 429, true, 'failing', 'Can\'t reach', 'The site asked us to check its feed less often for now.', "You don't need to do anything. We'll give the site a short rest, then check the feed again."],
    ['other 4xx', 'http_4xx', 400, false, 'failing', 'Can\'t reach', 'The site said no when we asked for its feed.', "The feed's address may be wrong. If the site lists another feed, add it as a new feed, then unsubscribe from this one."],
    ['not_a_feed', 'not_a_feed', null, false, 'address', 'Address broken', "The feed's address now opens a normal web page on the site, not a feed.", `The site may have moved its feed. ${NEW_ADDRESS}`],
    ['parse_error', 'parse_error', null, true, 'failing', 'Can\'t reach', "The site sent its feed in a broken form, so we couldn't read it.", `${FIX_SOON} ${RETRY}`],
    ['too_large', 'too_large', null, false, 'failing', 'Can\'t reach', 'This feed is too big for us to read.', 'Look on the site for a smaller feed, like one for a single topic. Add that one as a new feed, then unsubscribe from this one.'],
    ['blocked_url', 'blocked_url', null, false, 'failing', 'Can\'t reach', "The feed's address points to a place we don't read from, to keep your account safe.", "Use the site's public feed instead: add it as a new feed, then unsubscribe from this one."],
    ['invalid_url', 'invalid_url', null, false, 'address', 'Address broken', "The feed's address isn't a correct web address.", 'The address may have a typing mistake. Add the right address as a new feed, then unsubscribe from this one.'],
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
        const [label, , , retryable, kind, pill, what, can] = row;

        test(label, () => {
            const status = feedStatus(feed('error', error(row)));

            expect(status).toMatchObject({
                kind,
                pill,
                what,
                can,
                action: retryable ? 'retry' : 'settings',
                primary: retryable ? 'retry' : 'add-new-address',
                offersNewAddress: !retryable,
            });
        });
    }

    test('a failing feed says "this feed" in its headline', () => {
        expect(feedStatus(feed('error', { code: 'timeout', status: null, retryable: true }))?.headline).toBe("Couldn't reach this feed.");
        expect(feedStatus(feed('error', { code: 'http_4xx', status: 404, retryable: false }))?.headline).toBe("This feed's address stopped working.");
    });

    for (const row of ROWS) {
        const [label, , , retryable, , , what] = row;

        test(`dead after ${label} keeps what happened, with its own "what you can do"`, () => {
            expect(feedStatus(feed('dead', error(row)))).toMatchObject({
                kind: 'dead',
                pill: 'Stopped working',
                headline: 'This feed has stopped working.',
                what: `We have tried to get this feed for more than a week. ${what}`,
                can: retryable ? DEAD_RETRY : DEAD_NO_RETRY,
                action: retryable ? 'retry' : 'settings',
                primary: retryable ? 'retry' : 'add-new-address',
                offersNewAddress: true,
            });
        });
    }

    test('a dead feed whose last error is a retryable 503 still offers Retry', () => {
        const status = feedStatus(feed('dead', { code: 'http_5xx', status: 503, retryable: true }));

        expect(status?.action).toBe('retry');
        expect(status?.what.startsWith('We have tried to get this feed for more than a week.')).toBe(true);
    });

    // The box then leads with Manage in Settings, so the copy can't promise "try now"; a new address is offered beside it.
    for (const row of ROWS.filter(([, code, status]) => ['timeout', 'network', 'http_5xx', 'parse_error'].includes(code) || status === 429)) {
        const [label, , , , , , what] = row;

        test(`${label} that can't be retried points to Settings and keeps what happened`, () => {
            const stopped = { ...error(row), retryable: false };

            expect(feedStatus(feed('error', stopped))).toMatchObject({ what, can: NO_RETRY, action: 'settings', primary: 'settings', offersNewAddress: true });
            expect(feedStatus(feed('dead', stopped))).toMatchObject({ can: DEAD_NO_RETRY, action: 'settings', primary: 'add-new-address', offersNewAddress: true });
        });
    }

    test('an error feed with no last error offers Settings, so its copy points there too', () => {
        expect(feedStatus(feed('error', null))).toMatchObject({ can: NO_RETRY, action: 'settings', primary: 'settings', offersNewAddress: true });
    });

    // A problem only a new address fixes, which the server still lets the reader retry: Retry leads, the new address follows.
    test('a retryable private feed offers Retry first and a new address too', () => {
        expect(feedStatus(feed('error', { code: 'http_4xx', status: 403, retryable: true }))).toMatchObject({ action: 'retry', primary: 'retry', offersNewAddress: true });
    });

    test('a dead feed with no last error falls back to Settings', () => {
        expect(feedStatus(feed('dead', null))).toMatchObject({ kind: 'dead', action: 'settings' });
    });

    test('an error feed with no last error gets the generic failing copy', () => {
        expect(feedStatus(feed('error', null))).toMatchObject({ kind: 'failing', what: "We couldn't reach the site at all." });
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
            headline: '',
            what: "The feed works; the site just hasn't posted anything new for a while. We'll keep checking.",
            can: 'Nothing is broken. Keep the feed for when the site posts again, or remove it in Settings.',
            action: 'settings',
            primary: 'settings',
            offersNewAddress: false,
        });
    });

    test('the copy has no title, backend words, idioms or vague "address"', () => {
        const all = [
            ...ROWS.flatMap((row) => [feedStatus(feed('error', error(row))), feedStatus(feed('dead', error(row)))]),
            ...ROWS.map((row) => feedStatus(feed('error', { ...error(row), retryable: false }))),
            feedStatus(feed('stale', null)),
        ];

        const texts = [...all.flatMap((status) => [status?.headline, status?.what, status?.can]), retryWaitMessage('limit'), retryWaitMessage('busy')];

        for (const text of texts) {
            expect(text).not.toContain('Secret Title');
            expect(text).not.toMatch(/\d{3}|server|http|request|url|error code/i);
            expect(text).not.toMatch(/garbled|sorted|on its end|turned away|\bdown\b/i);
            expect(text).not.toMatch(/\b(this|its|an?) address\b/i);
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
