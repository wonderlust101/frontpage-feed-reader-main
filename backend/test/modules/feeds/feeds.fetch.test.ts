// The one way the server downloads a feed, with its own settings: the per-host limit, the size and time limits, and
// reading what came back. Redirects, private addresses and compression are in lib/feed/fetch.test.ts.

import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from 'bun:test';
import * as feedReader from '../../../src/lib/feed/feed-reader';
import { fetchUpstream, hostLimiter, readFetchedFeed, slowFeedUrls } from '../../../src/modules/feeds/feeds.fetch';
import { httpErrorFrom } from '../../helpers/errors';
import { startFeedServer } from '../../helpers/feed-server';

let upstream: ReturnType<typeof startFeedServer>;

beforeAll(() => {
    upstream = startFeedServer();
});

afterAll(async () => {
    await upstream.stop();
});

afterEach(() => {
    mock.restore();
});

// Downloads and reads the feed at `path`.
async function readFeed(path: string) {
    const result = await fetchUpstream(new URL(path, upstream.url), {});

    if (result.notModified)
        throw new Error('expected a download');

    return readFetchedFeed(result, `${upstream.url}${path}`);
}

describe('fetchUpstream and readFetchedFeed', () => {
    test('a feed is downloaded and read', async () => {
        const feed = await readFeed('/feed.xml');

        expect(feed).toMatchObject({ url: `${upstream.url}/feed.xml`, format: 'rss2', title: 'CDATA & Title' });
        expect(feed.items[0]).toMatchObject({ title: 'Full content item', author: 'Grace Hopper', publishedAt: '2025-06-10T09:00:00.000Z', hasFullContent: true });
    });

    test('the charset comes from the Content-Type header', async () => {
        expect((await readFeed('/latin1.xml')).items[0]?.title).toBe('Grüße aus München');
    });

    test('a redirected feed has its final address, and the one asked for beside it', async () => {
        expect(await readFeed('/moved-permanently')).toMatchObject({ url: `${upstream.url}/feed.xml`, requestedUrl: `${upstream.url}/moved-permanently` });
    });

    test.each([
        ['a web page', '/html', 422, 'not_a_feed', false],
        ['a 404', '/missing', 502, 'http_4xx', false],
        ['a 500', '/error', 502, 'http_5xx', true],
        ['a timeout', '/slow', 504, 'timeout', true],
        ['a feed over the size limit', '/zip-bomb', 422, 'too_large', false],
    ] as const)('%s fails with its own code', async (_label, path, status, code, retryable) => {
        expect(await httpErrorFrom(readFeed(path))).toMatchObject({ status, code, retryable });
    });

    test('a feed that came quickly but takes a second to read counts as slow too', async () => {
        const url = `${upstream.url}/feed.xml`;
        const feed = await readFeed('/feed.xml');

        expect(feed.readMs).toBeGreaterThan(0);
        expect(slowFeedUrls()).not.toContain(url);

        spyOn(feedReader, 'readFeed').mockResolvedValue({ ...feed, readMs: 1_000 });
        await readFeed('/feed.xml');
        expect(slowFeedUrls()).toContain(url);
    });

    test('a busy host: 429 with the seconds to wait, without downloading', async () => {
        spyOn(hostLimiter, 'acquire').mockResolvedValue(null);

        const before = upstream.hits['/feed.xml'] ?? 0;

        expect(await httpErrorFrom(readFeed('/feed.xml'))).toMatchObject({ status: 429, code: 'rate_limited', retryable: true, retryAfterSeconds: 5 });
        expect(upstream.hits['/feed.xml'] ?? 0).toBe(before);
    });
});
