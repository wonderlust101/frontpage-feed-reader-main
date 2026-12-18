// Live check against the real curated feeds (data/sample-feeds.json) and the wider sample list
// (packages/shared/data/frontpage-sample-feeds.json, with its edge cases). Skipped unless LIVE_FEEDS=1, so CI stays offline:
//   LIVE_FEEDS=1 bun run test:live
// Real sites change: a failure here is news about a feed, to check by hand before blaming the code.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { FeedErrorResponse, FetchFeedResponse } from '@frontpage/shared';
import frontpageFeeds from '../../../packages/shared/data/frontpage-sample-feeds.json';
import sampleFeeds from '../../data/sample-feeds.json';
import { startFetchTestServer } from '../helpers/test-server';

const feeds = sampleFeeds.categories.flatMap((category) => category.feeds);
const frontpageList = frontpageFeeds.categories.flatMap((category) => category.feeds);

// What each kind of edge-case entry must answer.
const EDGE_CASE_ERRORS: Record<string, { status: number; code: string; upstreamStatus?: number }> = {
    dead_url: { status: 502, code: 'http_4xx', upstreamStatus: 404 },
    // A bot wall answers 403, or sometimes 404, to readers it turns away.
    blocks_readers: { status: 502, code: 'http_4xx' },
};

type FetchBody = Partial<FetchFeedResponse & FeedErrorResponse>;

/**
 * Fetches a feed through the API and checks it reads cleanly: a title, items with titles and web links, no script in
 * the content, ISO dates, and no summary that is only a link label or a feed's boilerplate tail.
 */
async function expectCleanFeed(apiUrl: string, feedUrl: string) {
    const res = await fetch(`${apiUrl}/api/fetch?url=${encodeURIComponent(feedUrl)}`);
    const body = (await res.json()) as FetchBody;

    expect({ status: res.status, error: body.error }).toEqual({ status: 200, error: undefined });

    const feed = body.feed!;

    expect(feed.title).not.toBe('');
    expect(feed.items.length).toBeGreaterThan(0);

    for (const item of feed.items) {
        expect(item.title).not.toBe('');
        expect(item.url).toMatch(/^https?:\/\//);
        expect(item.contentHtml).not.toMatch(/<script|\son[a-z]+=|javascript:/i);
        expect(item.summary).not.toMatch(/^(?:Comments|Read more|Continue reading)$|appeared first on|\[(?:…|\.\.\.)\]$/i);

        if (item.publishedAt)
            expect(new Date(item.publishedAt).toISOString()).toBe(item.publishedAt);
    }
}

describe.skipIf(!process.env.LIVE_FEEDS)('live curated feeds via GET /api/fetch', () => {
    let api: Awaited<ReturnType<typeof startFetchTestServer>>;

    beforeAll(async () => {
        api = await startFetchTestServer();
    });

    afterAll(async () => {
        await api?.close();
    });

    test('there are 19 curated feeds', () => {
        expect(feeds).toHaveLength(19);
    });

    test.each(feeds.map((feed) => [feed.title, feed.feedUrl] as const))(
        '%s returns clean JSON',
        async (_title, feedUrl) => {
            await expectCleanFeed(api.url, feedUrl);
        },
        30_000,
    );
});

describe.skipIf(!process.env.LIVE_FEEDS)('live sample list via GET /api/fetch', () => {
    let api: Awaited<ReturnType<typeof startFetchTestServer>>;

    beforeAll(async () => {
        api = await startFetchTestServer();
    });

    afterAll(async () => {
        await api?.close();
    });

    test.each(frontpageList.map((feed) => [feed.title, feed.feedUrl] as const))(
        '%s returns clean JSON',
        async (_title, feedUrl) => {
            await expectCleanFeed(api.url, feedUrl);
        },
        30_000,
    );

    test.each(frontpageFeeds.edgeCases.filter((entry) => entry.edgeCase in EDGE_CASE_ERRORS).map((entry) => [entry.title, entry] as const))(
        '%s fails as its edge case says',
        async (_title, entry) => {
            const res = await fetch(`${api.url}/api/fetch?url=${encodeURIComponent(entry.feedUrl)}`);
            const { error } = (await res.json()) as FetchBody;

            expect({ status: res.status, ...error }).toMatchObject(EDGE_CASE_ERRORS[entry.edgeCase]!);
        },
        30_000,
    );
});
