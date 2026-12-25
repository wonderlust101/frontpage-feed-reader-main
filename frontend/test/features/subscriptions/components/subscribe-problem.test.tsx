// Every reason a feed couldn't be added fits its two lines at 320px: 52 characters with the site cut to 12, as measured in
// a browser (the test DOM can't lay text out). The reader's own rate limit names the wait from the server's Retry-After.

import type { ApiErrorCode } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { problemSentence } from '../../../../src/features/subscriptions/components/subscribe-problem';
import type { RequestFailure } from '../../../../src/lib/api/browser';

const BUDGET = 52;
const HOST = 'engineering.atlassian.com';
const CUT_HOST = HOST.slice(0, 12);

const FAILURES: RequestFailure[] = [
    ...(['not_a_feed', 'timeout', 'http_4xx', 'http_5xx', 'network', 'parse_error', 'too_large'] satisfies ApiErrorCode[]).map((code) => ({ status: 422, code, retryable: false })),
    // The last one has no line of its own: the shared fallback.
    ...(['invalid_url', 'blocked_url', 'subscription_limit_reached', 'category_not_found', 'internal_error'] satisfies ApiErrorCode[]).map((code) => ({ status: 400, code, retryable: false })),
    { status: 502, code: 'http_4xx', retryable: false, upstreamStatus: 403 },
    { status: 429, code: 'rate_limited', retryable: true, retryAfterSeconds: 5 },
    { status: 429, code: 'rate_limited', retryable: true, retryAfterSeconds: 600 },
    { status: 0, retryable: true, offline: true },
    { status: 0, retryable: true, offline: false },
];

describe('problemSentence', () => {
    test.each(FAILURES.map((failure) => [failure.code ?? `status ${failure.status}${failure.offline ? ', offline' : ''}`, failure] as const))('%s fits two lines at 320px', (_, failure) => {
        // The no-feed error and a refused address end in their help's toggle.
        const toggle = failure.code === 'not_a_feed' ? ' How to Find One?' : failure.code === 'blocked_url' ? ' What Works?' : '';
        const sentence = `${problemSentence(failure, HOST).replace(HOST, CUT_HOST)}${toggle}`;

        expect(sentence.length).toBeLessThanOrEqual(BUDGET);
    });

    test('the reader’s own limit names the minutes to wait', () => {
        const limited = (seconds: number): RequestFailure => ({ status: 429, code: 'rate_limited', retryable: true, retryAfterSeconds: seconds });

        expect(problemSentence(limited(600), HOST)).toBe('Too many lookups in a row. Try again in 10 minutes.');
        expect(problemSentence(limited(61), HOST)).toBe('Too many lookups in a row. Try again in 2 minutes.');
        expect(problemSentence(limited(60), HOST)).toBe('Too many lookups in a row. Try again in a minute.');
        expect(problemSentence(limited(5), HOST)).toBe('That site is busy. Try again in a few seconds.');
    });

    test('a site that answers 403 blocks feed readers, and its feed link may still work', () => {
        expect(problemSentence({ status: 502, code: 'http_4xx', retryable: false, upstreamStatus: 403 }, HOST)).toBe(`${HOST} blocks feed readers. Try its feed link.`);
    });

    test('a feed link that answers 403 just says so: the reader already pasted the feed', () => {
        expect(problemSentence({ status: 502, code: 'http_4xx', retryable: false, upstreamStatus: 403 }, 'kotaku.com/feed')).toBe('kotaku.com blocks feed readers.');
    });

    test.each([401, 404, 410, undefined])('any other 4xx (%p) has no page at that address', (upstreamStatus) => {
        expect(problemSentence({ status: 502, code: 'http_4xx', retryable: false, upstreamStatus }, HOST)).toBe(`${HOST} has no page at that address.`);
    });

    test('a site that can’t be reached isn’t named: the address may be wrong', () => {
        expect(problemSentence({ status: 502, code: 'network', retryable: true }, HOST)).toBe('Can’t reach that site. Check the address.');
    });
});
