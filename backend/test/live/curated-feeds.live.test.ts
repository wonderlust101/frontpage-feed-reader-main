// Live check against the real guest catalogue (packages/shared/data/frontpage-sample-feeds.json) and its edge cases.
// Skipped unless LIVE_FEEDS=1, so CI stays offline:
//   LIVE_FEEDS=1 bun run test:live
// Real sites change: a failure here is news about a feed, to check by hand before blaming the code.

import { describe, expect, test } from 'bun:test';
import frontpageFeeds from '../../../packages/shared/data/frontpage-sample-feeds.json';
import { env } from '../../src/config/env';
import { HttpError } from '../../src/errors';
import { fetchUpstream, readFetchedFeed } from '../../src/modules/feeds/feeds.fetch';
import { httpErrorFrom } from '../helpers/errors';
import { unsafeMarkup } from '../helpers/unsafe-markup';

const frontpageList = frontpageFeeds.categories.flatMap((category) => category.feeds);

// A site can stumble once: news is what fails three times.
const TRIES = { timeout: 45_000, retry: 2 };

// What each kind of edge-case entry must answer.
const EDGE_CASE_ERRORS: Record<string, { status: number; code: string; upstreamStatus?: number }> = {
    dead_url: { status: 502, code: 'http_4xx', upstreamStatus: 404 },
    // A bot wall answers 403, or sometimes 404, to readers it turns away.
    blocks_readers: { status: 502, code: 'http_4xx' },
};

/**
 * Whether a site turned this machine away (a bot wall's 403 or 415, a 429, or ESPN's empty page): news about who asks, such as
 * GitHub's machines, not about the feed. One that is gone answers 404 or 410.
 */
function isRefusal(err: unknown): err is HttpError {
    if (!(err instanceof HttpError))
        return false;

    return err.code === 'http_4xx' ? err.upstreamStatus !== 404 && err.upstreamStatus !== 410 : err.message === 'The response was empty';
}

/**
 * Downloads a feed as the server does and checks it reads cleanly: no permanent redirect, a title, items with titles and web
 * links, no script in the content, ISO dates, and no summary that is only a link label or a feed's boilerplate tail.
 */
async function expectCleanFeed(feedUrl: string) {
    const result = await fetchUpstream(new URL(feedUrl), {}, undefined, 2 * env.FEED_FETCH_TIMEOUT_MS);

    if (result.notModified)
        throw new Error('answered 304 to a request without validators');

    // The seed matches feeds by exact URL and a refresh follows a permanent move, so the JSON must hold the final URL.
    expect(result.redirect?.permanent ? result.redirect.to : null).toBeNull();

    const feed = await readFetchedFeed(result, feedUrl);

    expect(feed.title).not.toBe('');
    expect(feed.items.length).toBeGreaterThan(0);

    for (const item of feed.items) {
        expect(item.title).not.toBe('');
        expect(item.url).toMatch(/^https?:\/\//);
        expect(unsafeMarkup(item.contentHtml)).toEqual([]);
        expect(item.summary).not.toMatch(/^(?:Comments|Read more|Continue reading)$|appeared first on|\[(?:…|\.\.\.)\]$/i);

        if (item.publishedAt)
            expect(new Date(item.publishedAt).toISOString()).toBe(item.publishedAt);
    }
}

describe.skipIf(!process.env.LIVE_FEEDS)('live catalogue', () => {
    test.each(frontpageList.map((feed) => [feed.title, feed.feedUrl] as const))(
        '%s reads cleanly',
        async (title, feedUrl) => {
            try {
                await expectCleanFeed(feedUrl);
            } catch (err) {
                if (!isRefusal(err))
                    throw err;

                console.warn(`Not checked: ${title} refused this machine (${err.upstreamStatus ?? 'an empty page'})`);
            }
        },
        TRIES,
    );

    test.each(frontpageFeeds.edgeCases.filter((entry) => entry.edgeCase in EDGE_CASE_ERRORS).map((entry) => [entry.title, entry] as const))(
        '%s fails as its edge case says',
        async (_title, entry) => {
            expect(await httpErrorFrom(fetchUpstream(new URL(entry.feedUrl), {}))).toMatchObject(EDGE_CASE_ERRORS[entry.edgeCase]!);
        },
        TRIES,
    );
});
