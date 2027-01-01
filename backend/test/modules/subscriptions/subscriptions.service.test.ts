// The subscriptions service against an in-memory Postgres (PGlite) and the local fake feed server: subscribing (fetch,
// reuse, errors, duplicates), listing with health, retrying a failing feed, renaming and moving, and that only the owner
// can touch a subscription. Removing (one or several) is in subscriptions.batch.test.ts.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { and, eq, sql } from 'drizzle-orm';
import { MAX_SUBSCRIPTIONS } from '@frontpage/shared';
import { categories, feeds, items, subscriptions } from '../../../src/db/schema';
import { iconLink } from '../../../src/modules/images/images.links';
import { hostLimiter } from '../../../src/modules/feeds/feeds.fetch';
import { removeSubscriptions } from '../../../src/modules/subscriptions/subscriptions.batch';
import * as feedsIngest from '../../../src/modules/feeds/feeds.ingest';
import { listSubscriptions, retrySubscription, subscribe, updateSubscription } from '../../../src/modules/subscriptions/subscriptions.service';
import { startFeedServer } from '../../helpers/feed-server';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { SAMPLE_UUID, followManyFeeds, newCategory, newFeed, newUser } from '../../helpers/factories';

const T1 = new Date('2026-03-01T10:00:00.000Z');
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let server: ReturnType<typeof startFeedServer>;

beforeAll(async () => {
    testDb = await createTestDb();
    server = startFeedServer();
});

afterAll(async () => {
    await server.stop();
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table feeds, users cascade`);
});

afterEach(() => {
    mock.restore();
});

// `ms` milliseconds after T1.
function after(ms: number): Date {
    return new Date(T1.getTime() + ms);
}

// Serves a small RSS feed called `title` at `path` (two undated items, so they count as new when first seen) and returns its URL.
function serveFeed(path: string, title: string, overrides: { image?: string } = {}): string {
    const image = overrides.image ? `<image><url>${overrides.image}</url><title>${title}</title><link>https://site.example/</link></image>` : '';
    const entries = ['one', 'two'].map((guid) => `<item><guid>${guid}</guid><title>${title} ${guid}</title><link>https://site.example/${guid}</link></item>`);

    server.serve(
        path,
        `<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title><link>https://site.example/</link>` +
            `<description>About ${title}</description>${image}${entries.join('')}</channel></rss>`,
    );

    return `${server.url}${path}`;
}

// Serves a web page at `path` whose <head> links to `feedHref` (no link when null) and returns its URL.
function servePage(path: string, feedHref: string | null): string {
    const link = feedHref ? `<link rel="alternate" type="application/rss+xml" title="Feed" href="${feedHref}">` : '';

    server.serve(path, `<!doctype html><html><head><title>Site</title>${link}</head><body><p>Hello</p></body></html>`, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });

    return `${server.url}${path}`;
}

// Every stored subscription row of `userId`.
function subscriptionRowsOf(userId: string) {
    return testDb.db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
}

describe('subscribe', () => {
    test('fetches and stores a new feed, and answers with its title, description, icon, health and last success', async () => {
        const url = serveFeed('/new.xml', 'CSS Weekly', { image: 'https://site.example/logo.png' });
        const reader = await newUser(testDb.db);

        const { subscription } = await subscribe(testDb.db, reader, { url }, T1);

        expect(subscription).toMatchObject({
            url,
            title: 'CSS Weekly',
            feedTitle: 'CSS Weekly',
            customTitle: null,
            description: 'About CSS Weekly',
            siteUrl: 'https://site.example/',
            iconUrl: null,
            categoryId: null,
            health: 'active',
            lastSuccessAt: T1.toISOString(),
            lastFetchedAt: T1.toISOString(),
            lastError: null,
        });
        expect(await testDb.db.select().from(items).where(eq(items.feedId, subscription.feedId))).toHaveLength(2);
        expect(await subscriptionRowsOf(reader)).toHaveLength(1);
    });

    test('a feed with no stored icon has iconUrl null', async () => {
        const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: serveFeed('/no-image.xml', 'Plain') }, T1);

        expect(subscription.iconUrl).toBeNull();
    });

    test('a stored icon gives the icon link with its hash', async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/icon.xml', 'Iconic') }, T1);

        await testDb.db.update(feeds).set({ iconHash: 'abc123' }).where(eq(feeds.id, subscription.feedId));

        expect((await listSubscriptions(testDb.db, reader, T1))[0]!.iconUrl).toBe(iconLink(subscription.feedId, 'abc123'));
    });

    test('reuses a stored feed fetched successfully under 15 minutes ago, without fetching it again', async () => {
        const url = serveFeed('/fresh.xml', 'Fresh');

        await subscribe(testDb.db, await newUser(testDb.db), { url }, T1);

        const { subscription: second } = await subscribe(testDb.db, await newUser(testDb.db), { url }, after(14 * MINUTE_MS));

        expect(server.hits['/fresh.xml']).toBe(1);
        expect(second.lastSuccessAt).toBe(T1.toISOString());
    });

    test('fetches a stored feed again when its last success is 15+ minutes old', async () => {
        const url = serveFeed('/older.xml', 'Older');

        await subscribe(testDb.db, await newUser(testDb.db), { url }, T1);

        const { subscription: second } = await subscribe(testDb.db, await newUser(testDb.db), { url }, after(20 * MINUTE_MS));

        expect(server.hits['/older.xml']).toBe(2);
        expect(second.lastSuccessAt).toBe(after(20 * MINUTE_MS).toISOString());
    });

    test('fetches a stored feed again when its last fetch failed, even a minute later', async () => {
        const url = serveFeed('/flaky.xml', 'Flaky');

        await subscribe(testDb.db, await newUser(testDb.db), { url }, T1);
        await testDb.db.update(feeds).set({ lastErrorCode: 'http_5xx', lastErrorMessage: 'boom', consecutiveFailures: 1 }).where(eq(feeds.url, url));

        const { subscription: second } = await subscribe(testDb.db, await newUser(testDb.db), { url }, after(MINUTE_MS));

        expect(server.hits['/flaky.xml']).toBe(2);
        expect(second).toMatchObject({ health: 'active', lastError: null });
    });

    // /unhurried answers in the time the background gives a feed, not in the time a reader waits.
    test.each([
        { what: 'down for a moment', path: '/error', code: 'http_5xx' },
        { what: 'too slow for a reader', path: '/unhurried', code: 'timeout' },
    ])('a try that fails leaves the stored feed as it was for its followers: $what', async ({ path, code }) => {
        const feedId = await newFeed(testDb.db, { url: `${server.url}${path}`, lastFetchedAt: T1, lastSuccessAt: T1, nextFetchAt: after(15 * MINUTE_MS) });
        const storedFeed = () => testDb.db.select().from(feeds).where(eq(feeds.id, feedId));
        const before = await storedFeed();
        const hitsBefore = server.hits[path] ?? 0;
        const err = await httpErrorFrom(subscribe(testDb.db, await newUser(testDb.db), { url: `${server.url}${path}` }, after(20 * MINUTE_MS)));

        expect(err.code).toBe(code);
        expect(server.hits[path]).toBe(hitsBefore + 1);
        expect(await storedFeed()).toEqual(before);
    });

    test('a page that is not a feed, on a site with none at its usual addresses → 422 not_a_feed, and nothing is stored', async () => {
        const reader = await newUser(testDb.db);
        // Its own server, so the shared one's /feed.xml stays served for the other tests.
        const site = startFeedServer();
        const paths = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom', '/atom.xml', '/index.xml', '/feed/rss/'];

        site.serve('/feed.xml', 'gone', { status: 404 });

        try {
            const err = await httpErrorFrom(subscribe(testDb.db, reader, { url: `${site.url}/html` }, T1));

            expect(err).toMatchObject({ status: 422, code: 'not_a_feed', message: 'No feed on this site or at its usual feed addresses' });
            expect(paths.map((path) => site.hits[path])).toEqual(paths.map(() => 1));
        } finally {
            await site.stop();
        }

        expect(await testDb.db.select().from(feeds)).toEqual([]);
        expect(await subscriptionRowsOf(reader)).toEqual([]);
    });

    test('a feed that is gone → 502 http_4xx with the upstream status, and nothing is stored', async () => {
        const err = await httpErrorFrom(subscribe(testDb.db, await newUser(testDb.db), { url: `${server.url}/gone` }, T1));

        expect(err).toMatchObject({ status: 502, code: 'http_4xx', upstreamStatus: 410 });
        expect(await testDb.db.select().from(feeds)).toEqual([]);
    });

    test('a busy feed host → 429 rate_limited with a wait, and nothing is stored', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/busy.xml', 'Busy');

        spyOn(hostLimiter, 'acquire').mockResolvedValue(null);

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url }, T1));

        expect(err).toMatchObject({ status: 429, code: 'rate_limited', retryable: true, retryAfterSeconds: 5 });
        expect(await testDb.db.select().from(feeds)).toEqual([]);
        expect(await subscriptionRowsOf(reader)).toEqual([]);
    });

    test('an empty URL → 400 invalid_url', async () => {
        expect(await httpErrorFrom(subscribe(testDb.db, await newUser(testDb.db), { url: '' }, T1))).toMatchObject({ status: 400, code: 'invalid_url' });
    });

    test("subscribes into one of the reader's categories", async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');

        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/design.xml', 'Design'), categoryId: design }, T1);

        expect(subscription.categoryId).toBe(design);
    });

    test('a categoryId that does not exist → 404 category_not_found, before any fetch', async () => {
        const url = serveFeed('/nowhere.xml', 'Nowhere');

        const err = await httpErrorFrom(subscribe(testDb.db, await newUser(testDb.db), { url, categoryId: SAMPLE_UUID }, T1));

        expect(err).toMatchObject({ status: 404, code: 'category_not_found' });
        expect(server.hits['/nowhere.xml']).toBeUndefined();
    });

    test('a category deleted while the feed downloads → 404 category_not_found, and nothing is followed', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const { acquire } = hostLimiter;

        spyOn(hostLimiter, 'acquire').mockImplementation(async (...args) => {
            await testDb.db.delete(categories).where(eq(categories.id, design));

            return acquire(...args);
        });

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url: serveFeed('/deleted-meanwhile.xml', 'Design'), categoryId: design }, T1));

        expect(err).toMatchObject({ status: 404, code: 'category_not_found' });
        expect(await listSubscriptions(testDb.db, reader)).toEqual([]);
    });
});

describe('subscribing past MAX_SUBSCRIPTIONS', () => {
    test('→ 409 subscription_limit_reached, before any fetch', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/one-too-many.xml', 'One too many');

        await followManyFeeds(testDb.db, reader, MAX_SUBSCRIPTIONS);

        expect(await httpErrorFrom(subscribe(testDb.db, reader, { url }, T1))).toMatchObject({ status: 409, code: 'subscription_limit_reached' });
        expect(server.hits['/one-too-many.xml']).toBeUndefined();
        expect(await subscriptionRowsOf(reader)).toHaveLength(MAX_SUBSCRIPTIONS);
    });
});

describe('subscribing through a web page (one hop to its feed link)', () => {
    test('a page that links its feed → subscribes to the feed, stored under the feed URL, found on the page', async () => {
        const reader = await newUser(testDb.db);
        const feedUrl = serveFeed('/site-feed.xml', 'Site');
        const pageUrl = servePage('/site', 'site-feed.xml');

        const { subscription, foundOn } = await subscribe(testDb.db, reader, { url: pageUrl }, T1);

        expect(subscription).toMatchObject({ url: feedUrl, title: 'Site', description: 'About Site' });
        expect(foundOn).toBe(pageUrl);
        expect(await testDb.db.select({ url: feeds.url }).from(feeds)).toEqual([{ url: feedUrl }]);
        expect([server.hits['/site'], server.hits['/site-feed.xml']]).toEqual([1, 1]);
    });

    test("a feed's own URL → found on nothing", async () => {
        const { foundOn } = await subscribe(testDb.db, await newUser(testDb.db), { url: serveFeed('/direct.xml', 'Direct') }, T1);

        expect(foundOn).toBeNull();
    });

    test('a page whose link leads to another page → 422 not_a_feed, and nothing is stored', async () => {
        const reader = await newUser(testDb.db);

        servePage('/second-page', '/third-page');

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url: servePage('/first-page', '/second-page') }, T1));

        expect(err).toMatchObject({ status: 422, code: 'not_a_feed' });
        expect(server.hits['/third-page']).toBeUndefined();
        expect(await testDb.db.select().from(feeds)).toEqual([]);
        expect(await subscriptionRowsOf(reader)).toEqual([]);
    });

    test('a page whose feed the reader already follows → 409 already_subscribed with that subscription, no second feed fetch', async () => {
        const reader = await newUser(testDb.db);
        const feedUrl = serveFeed('/followed.xml', 'Followed');
        const { subscription: first } = await subscribe(testDb.db, reader, { url: feedUrl }, T1);

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url: servePage('/followed-site', feedUrl) }, after(DAY_MS)));

        expect(err).toMatchObject({ status: 409, code: 'already_subscribed', subscriptionId: first.id });
        expect(server.hits['/followed.xml']).toBe(1);
    });

    test('a page whose feed another reader fetched minutes ago reuses the stored feed', async () => {
        const feedUrl = serveFeed('/shared.xml', 'Shared');

        await subscribe(testDb.db, await newUser(testDb.db), { url: feedUrl }, T1);

        const { foundOn } = await subscribe(testDb.db, await newUser(testDb.db), { url: servePage('/shared-site', feedUrl) }, after(MINUTE_MS));

        expect(foundOn).toBe(`${server.url}/shared-site`);
        expect(server.hits['/shared.xml']).toBe(1);
    });
});

describe("a page that links no feed: its site's usual feed addresses are tried", () => {
    // Each test gets its own site, so a feed served at /feed in one isn't found by another.
    let site: ReturnType<typeof startFeedServer>;

    beforeEach(() => {
        site = startFeedServer();
    });

    afterEach(async () => {
        await site.stop();
    });

    const rss = (title: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title><link>https://site.example/</link><item><guid>a</guid><title>A</title></item></channel></rss>`;

    test('a feed at /feed → subscribed there, found on the page', async () => {
        site.serve('/feed', rss('Guessed'));

        const { subscription, foundOn } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1);

        expect(subscription).toMatchObject({ url: `${site.url}/feed`, title: 'Guessed' });
        expect(foundOn).toBe(`${site.url}/html`);
        expect(site.hits['/rss']).toBeUndefined();
    });

    test('/feed missing, a feed at /rss → subscribed at /rss', async () => {
        site.serve('/rss', rss('Second try'));

        const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1);

        expect(subscription.url).toBe(`${site.url}/rss`);
        expect([site.hits['/feed'], site.hits['/rss'], site.hits['/atom.xml']]).toEqual([1, 1, undefined]);
    });

    test('a guessed address has its own time limit; the address the reader typed has the usual one', async () => {
        const ingest = spyOn(feedsIngest, 'ingestFeed');

        site.serve('/feed', rss('Timed'));
        await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1);

        expect(ingest.mock.calls.map(([, url, options]) => [url, options?.timeoutMs])).toEqual([[`${site.url}/html`, undefined], [`${site.url}/feed`, expect.any(Number)]]);
    });

    test('the feed at /feed is one the reader follows → 409 already_subscribed, and the search stops', async () => {
        const reader = await newUser(testDb.db);

        site.serve('/feed', rss('Followed'));

        const { subscription: first } = await subscribe(testDb.db, reader, { url: `${site.url}/feed` }, T1);
        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url: `${site.url}/html` }, after(DAY_MS)));

        expect(err).toMatchObject({ status: 409, code: 'already_subscribed', subscriptionId: first.id });
        expect(site.hits['/rss']).toBeUndefined();
    });

    test('a feed only at /feed/rss/ (nngroup.com) → subscribed there', async () => {
        site.serve('/feed.xml', 'gone', { status: 404 });
        site.serve('/feed/rss/', rss('NN/g'));

        const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1);

        expect(subscription.url).toBe(`${site.url}/feed/rss/`);
    });

    test("a feed linked only from the page's body → subscribed there, before any usual address is tried", async () => {
        site.serve('/home', '<html><head><title>Home</title></head><body><a href="/files/posts.xml">RSS</a></body></html>', { headers: { 'Content-Type': 'text/html' } });
        site.serve('/files/posts.xml', rss('Body link'));

        const { subscription, foundOn } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/home` }, T1);

        expect(subscription).toMatchObject({ url: `${site.url}/files/posts.xml`, title: 'Body link' });
        expect(foundOn).toBe(`${site.url}/home`);
        expect(site.hits['/feed']).toBeUndefined();
    });

    test('a body link that is not a feed → the usual addresses are still tried', async () => {
        site.serve('/home', '<html><head><title>Home</title></head><body><a href="/broken.xml">RSS</a></body></html>', { headers: { 'Content-Type': 'text/html' } });
        site.serve('/feed.xml', 'gone', { status: 404 });
        site.serve('/rss.xml', rss('Fallback'));

        const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/home` }, T1);

        expect(subscription.url).toBe(`${site.url}/rss.xml`);
        expect(site.hits['/broken.xml']).toBe(1);
    });

    test.each([
        ['a server error', '/feed', { status: 500 }, 'broken'],
        ['a file too large to be a feed', '/feed', {}, 'x'.repeat(5 * 1024 * 1024 + 1)],
    ])('%s at one usual address → the others are still tried', async (_answer, path, options, body) => {
        site.serve(path, body, options);
        site.serve('/feed.xml', rss('Further on'));

        const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1);

        expect(subscription.url).toBe(`${site.url}/feed.xml`);
        expect(site.hits[path]).toBe(1);
    });

    test('when the shared guess budget runs out, the search stops with "no feed" instead of trying the rest', async () => {
        const realNow = Date.now.bind(Date);
        // Ten seconds go by as soon as the first guess has been answered.
        const clock = spyOn(Date, 'now').mockImplementation(() => realNow() + (site.hits['/feed'] ? 11_000 : 0));

        try {
            const err = await httpErrorFrom(subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1));

            expect(err).toMatchObject({ status: 422, code: 'not_a_feed', message: 'No feed on this site or at its usual feed addresses' });
            expect([site.hits['/feed'], site.hits['/rss']]).toEqual([1, undefined]);
        } finally {
            clock.mockRestore();
        }
    });

    test('an address that times out counts as no feed there, and the next one is tried', async () => {
        // A body that never ends: the guess's shorter timeout gives up on it.
        site.serve('/feed', new ReadableStream({ start: () => {} }), { headers: { 'Content-Type': 'application/rss+xml' } });
        site.serve('/rss', rss('After the slow one'));

        const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, T1);

        expect(subscription.url).toBe(`${site.url}/rss`);
    });

    test('a stored feed at an address that fails is left as it was for its followers', async () => {
        site.serve('/feed', 'boom', { status: 500 });
        site.serve('/rss', rss('After the broken one'));

        const feedId = await newFeed(testDb.db, { url: `${site.url}/feed`, lastFetchedAt: T1, lastSuccessAt: T1, nextFetchAt: after(15 * MINUTE_MS) });
        const storedFeed = () => testDb.db.select().from(feeds).where(eq(feeds.id, feedId));
        const before = await storedFeed();

        await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/html` }, after(20 * MINUTE_MS));

        expect(site.hits['/feed']).toBe(1);
        expect(await storedFeed()).toEqual(before);
    });

    test("a body link to another site is tried only after the site's own addresses", async () => {
        const other = startFeedServer();

        try {
            // 127.0.0.1 and localhost are different sites to the search, like a blogroll link to a friend's blog.
            const otherFeed = `${other.url.replace('127.0.0.1', 'localhost')}/friend.xml`;

            other.serve('/friend.xml', rss('Friend'));
            site.serve('/home', `<html><head><title>Home</title></head><body><a href="${otherFeed}">A friend</a></body></html>`, { headers: { 'Content-Type': 'text/html' } });
            site.serve('/feed', rss('Own'));

            const { subscription } = await subscribe(testDb.db, await newUser(testDb.db), { url: `${site.url}/home` }, T1);

            expect(subscription).toMatchObject({ url: `${site.url}/feed`, title: 'Own' });
            expect(other.hits['/friend.xml']).toBeUndefined();
        } finally {
            await other.stop();
        }
    });
});

describe('subscribing when the reader cancels', () => {
    test('rejects with the reason, and nothing is fetched or stored', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/cancelled.xml', 'Cancelled');

        await expect(subscribe(testDb.db, reader, { url }, T1, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
        expect(server.hits['/cancelled.xml']).toBeUndefined();
        expect(await testDb.db.select().from(feeds)).toEqual([]);
        expect(await subscriptionRowsOf(reader)).toEqual([]);
    });
});

describe('subscribing to a feed the reader already follows', () => {
    test('→ 409 already_subscribed with the existing subscription id, without fetching again', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/twice.xml', 'Twice');
        const { subscription: first } = await subscribe(testDb.db, reader, { url }, T1);

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url }, after(DAY_MS)));

        expect(err).toMatchObject({ status: 409, code: 'already_subscribed', subscriptionId: first.id });
        expect(server.hits['/twice.xml']).toBe(1);
        expect(await subscriptionRowsOf(reader)).toHaveLength(1);
    });

    test('→ 409 also when a different URL permanently redirects to it', async () => {
        const reader = await newUser(testDb.db);
        const { subscription: first } = await subscribe(testDb.db, reader, { url: `${server.url}/feed.xml` }, T1);

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url: `${server.url}/moved-permanently` }, T1));

        expect(err).toMatchObject({ status: 409, code: 'already_subscribed', subscriptionId: first.id });
        expect(await subscriptionRowsOf(reader)).toHaveLength(1);
    });

    test('two subscribes racing for the same feed → one subscription and one 409', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/race.xml', 'Race');

        const results = await Promise.allSettled([subscribe(testDb.db, reader, { url }, T1), subscribe(testDb.db, reader, { url }, T1)]);

        expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);

        const failure = results.find((result) => result.status === 'rejected');

        expect(failure?.reason).toMatchObject({ status: 409, code: 'already_subscribed' });
        expect(await subscriptionRowsOf(reader)).toHaveLength(1);
    });
});

describe('listSubscriptions', () => {
    test('a new reader has none', async () => {
        expect(await listSubscriptions(testDb.db, await newUser(testDb.db), T1)).toEqual([]);
    });

    test('sorts by the title the reader sees (custom title first), ignoring case', async () => {
        const reader = await newUser(testDb.db);

        await subscribe(testDb.db, reader, { url: serveFeed('/beta.xml', 'beta') }, T1);
        await subscribe(testDb.db, reader, { url: serveFeed('/alpha.xml', 'Alpha') }, T1);

        const { subscription: gamma } = await subscribe(testDb.db, reader, { url: serveFeed('/gamma.xml', 'Gamma') }, T1);

        await updateSubscription(testDb.db, reader, gamma.id, { customTitle: 'aardvark' }, T1);

        const list = await listSubscriptions(testDb.db, reader, T1);

        expect(list.map((subscription) => subscription.title)).toEqual(['aardvark', 'Alpha', 'beta']);
    });

    test('leaves out the feed description (one subscription on its own carries it) and reports pinPosition', async () => {
        const reader = await newUser(testDb.db);
        const { subscription: subscribed } = await subscribe(testDb.db, reader, { url: serveFeed('/described.xml', 'Described') }, T1);
        const [listed] = await listSubscriptions(testDb.db, reader, T1);

        expect(subscribed.description).toBe('About Described');
        expect(listed).not.toHaveProperty('description');
        expect(listed?.pinPosition).toBeNull();
    });

    test("derives each feed's health and reports the last error and last success", async () => {
        const reader = await newUser(testDb.db);
        const now = after(10 * DAY_MS);

        for (const name of ['active', 'stale', 'error', 'dead'])
            await subscribe(testDb.db, reader, { url: serveFeed(`/${name}.xml`, name) }, T1);

        const update = (name: string, values: Partial<typeof feeds.$inferInsert>) =>
            testDb.db
                .update(feeds)
                .set(values)
                .where(eq(feeds.url, `${server.url}/${name}.xml`));

        await update('active', { lastSuccessAt: now, latestItemAt: after(9 * DAY_MS) });
        await update('stale', { lastSuccessAt: now, latestItemAt: new Date(now.getTime() - 40 * DAY_MS) });
        await update('error', { lastErrorCode: 'timeout', lastErrorMessage: 'Too slow', lastErrorRetryable: true, consecutiveFailures: 1 });
        await update('dead', { lastErrorCode: 'http_4xx', lastErrorMessage: 'Gone', lastErrorStatus: 410, consecutiveFailures: 6 });

        const list = await listSubscriptions(testDb.db, reader, now);

        expect(list.map((subscription) => [subscription.title, subscription.health, subscription.lastError?.code ?? null])).toEqual([
            ['active', 'active', null],
            ['dead', 'dead', 'http_4xx'],
            ['error', 'error', 'timeout'],
            ['stale', 'stale', null],
        ]);
        expect(list.find((subscription) => subscription.title === 'dead')).toMatchObject({
            lastSuccessAt: T1.toISOString(),
            lastError: { code: 'http_4xx', message: 'Gone', upstreamStatus: 410, retryable: false },
        });
        expect(list.find((subscription) => subscription.title === 'error')?.lastError).toEqual({ code: 'timeout', message: 'Too slow', upstreamStatus: null, retryable: true });
    });

    test('costs one query however many subscriptions there are', async () => {
        const reader = await newUser(testDb.db);

        for (const name of ['q1', 'q2', 'q3'])
            await subscribe(testDb.db, reader, { url: serveFeed(`/${name}.xml`, name) }, T1);

        testDb.queries.length = 0;

        await listSubscriptions(testDb.db, reader, T1);

        expect(testDb.queries).toHaveLength(1);
    });
});

describe('subscribing while the feed is merged away', () => {
    test('is tried again, and follows the feed that is left', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/merged-away.xml', 'Still here');
        const realIngest = feedsIngest.ingestFeed;
        // The first fetch's feed is gone by the time the subscription is written.
        const ingest = spyOn(feedsIngest, 'ingestFeed').mockImplementationOnce(async (...args) => ({ ...(await realIngest(...args)), feedId: SAMPLE_UUID })).mockImplementation(realIngest);

        try {
            expect((await subscribe(testDb.db, reader, { url }, T1)).subscription.title).toBe('Still here');
        } finally {
            ingest.mockRestore();
        }
    });
});

describe('retrySubscription', () => {
    // Subscribes a new reader to a working feed at `path` at T1, then records a background failure on it (2 in a row,
    // next fetch an hour after T1), as the scheduler would. Returns the reader, the subscription and the feed's URL.
    async function failingSubscription(path: string) {
        const reader = await newUser(testDb.db);
        const url = serveFeed(path, 'Flaky');
        const { subscription } = await subscribe(testDb.db, reader, { url }, T1);

        await testDb.db
            .update(feeds)
            .set({ lastErrorCode: 'http_5xx', lastErrorMessage: 'boom', lastErrorStatus: 503, lastErrorRetryable: true, consecutiveFailures: 2, nextFetchAt: after(60 * MINUTE_MS) })
            .where(eq(feeds.url, url));

        return { reader, subscription, url };
    }

    function feedRow(url: string) {
        return testDb.db
            .select()
            .from(feeds)
            .where(eq(feeds.url, url))
            .then(([row]) => row);
    }

    test('a feed merged into another one the reader follows is answered with that one', async () => {
        const { reader, subscription, url } = await failingSubscription('/old-home.xml');
        const kept = await subscribe(testDb.db, reader, { url: serveFeed('/new-home.xml', 'New home') }, T1);

        server.serve('/old-home.xml', null, { status: 301, headers: { Location: '/new-home.xml' } });

        const retried = await retrySubscription(testDb.db, reader, subscription.id, after(MINUTE_MS));

        expect(retried).toMatchObject({ id: kept.subscription.id, lastError: null });
        expect(await feedRow(url)).toBeUndefined();
    });

    test('a feed merged into one the reader doesn\'t follow keeps its subscription', async () => {
        const { reader, subscription } = await failingSubscription('/moving.xml');

        await subscribe(testDb.db, await newUser(testDb.db), { url: serveFeed('/moved-here.xml', 'Moved here') }, T1);
        server.serve('/moving.xml', null, { status: 301, headers: { Location: '/moved-here.xml' } });

        expect(await retrySubscription(testDb.db, reader, subscription.id, after(MINUTE_MS))).toMatchObject({ id: subscription.id, title: 'Moved here', lastError: null });
    });

    test('a healthy feed is returned as it is, without fetching it', async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/healthy.xml', 'Healthy') }, T1);

        const retried = await retrySubscription(testDb.db, reader, subscription.id, after(MINUTE_MS));

        expect(retried).toEqual(subscription);
        expect(server.hits['/healthy.xml']).toBe(1);
    });

    test('a failing feed that works again comes back active, with no error and a new last success', async () => {
        const { reader, subscription } = await failingSubscription('/recovered.xml');

        const retried = await retrySubscription(testDb.db, reader, subscription.id, after(MINUTE_MS));

        expect(server.hits['/recovered.xml']).toBe(2);
        expect(retried).toMatchObject({ id: subscription.id, health: 'active', lastError: null, lastSuccessAt: after(MINUTE_MS).toISOString() });
    });

    test.each([
        [404, 'http_4xx', false],
        [500, 'http_5xx', true],
    ])('a feed that still fails with %i is answered with its new error, and its backoff is unchanged', async (status, code, retryable) => {
        const { reader, subscription, url } = await failingSubscription(`/still-${status}.xml`);
        const before = await feedRow(url);

        server.serve(`/still-${status}.xml`, 'nope', { status });

        const retried = await retrySubscription(testDb.db, reader, subscription.id, after(MINUTE_MS));

        expect(retried).toMatchObject({ health: 'error', lastSuccessAt: T1.toISOString(), lastError: { code, upstreamStatus: status, retryable } });
        expect(await feedRow(url)).toMatchObject({ lastFetchedAt: after(MINUTE_MS), consecutiveFailures: 2, nextFetchAt: before!.nextFetchAt });
    });

    test("another reader's subscription → 404 subscription_not_found, and nothing is fetched", async () => {
        const { subscription } = await failingSubscription('/not-yours.xml');

        const err = await httpErrorFrom(retrySubscription(testDb.db, await newUser(testDb.db), subscription.id, after(MINUTE_MS)));

        expect(err).toMatchObject({ status: 404, code: 'subscription_not_found' });
        expect(server.hits['/not-yours.xml']).toBe(1);
    });

    test('a busy feed host → 429 rate_limited with a wait, and the feed is left as it was', async () => {
        const { reader, subscription, url } = await failingSubscription('/busy-retry.xml');
        const before = await feedRow(url);

        spyOn(hostLimiter, 'acquire').mockResolvedValue(null);

        const err = await httpErrorFrom(retrySubscription(testDb.db, reader, subscription.id, after(MINUTE_MS)));

        expect(err).toMatchObject({ status: 429, code: 'rate_limited', retryAfterSeconds: 5 });
        expect(await feedRow(url)).toEqual(before);
    });
});

describe('subscription slugs', () => {
    test('come from the feed title; the same title twice gets -2', async () => {
        const reader = await newUser(testDb.db);

        expect((await subscribe(testDb.db, reader, { url: serveFeed('/slug-a.xml', 'The Verge') }, T1)).subscription.slug).toBe('the-verge');
        expect((await subscribe(testDb.db, reader, { url: serveFeed('/slug-b.xml', 'The Verge!') }, T1)).subscription.slug).toBe('the-verge-2');
    });

    test('follow a custom title, and the feed title again when it is cleared', async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/slug-rename.xml', 'CSS-Tricks') }, T1);

        expect((await updateSubscription(testDb.db, reader, subscription.id, { customTitle: 'My CSS' }, T1)).slug).toBe('my-css');
        expect((await updateSubscription(testDb.db, reader, subscription.id, { categoryId: null }, T1)).slug).toBe('my-css');
        expect((await updateSubscription(testDb.db, reader, subscription.id, { customTitle: null }, T1)).slug).toBe('css-tricks');
    });

    test("the feed renaming itself upstream leaves the reader's slug alone", async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/slug-upstream.xml', 'Old Name') }, T1);

        await testDb.db.update(feeds).set({ title: 'New Name' }).where(eq(feeds.id, subscription.feedId));

        expect((await listSubscriptions(testDb.db, reader, T1))[0]).toMatchObject({ title: 'New Name', slug: 'old-name' });
    });
});

describe('updateSubscription', () => {
    test("renames, then clearing the custom title shows the feed's own title again", async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/rename.xml', 'CSS-Tricks') }, T1);

        const renamed = await updateSubscription(testDb.db, reader, subscription.id, { customTitle: 'My CSS' }, T1);

        expect(renamed).toMatchObject({ title: 'My CSS', customTitle: 'My CSS', feedTitle: 'CSS-Tricks' });

        const cleared = await updateSubscription(testDb.db, reader, subscription.id, { customTitle: null }, T1);

        expect(cleared).toMatchObject({ title: 'CSS-Tricks', customTitle: null });
    });

    test('moves to a category and back to Uncategorized, leaving the custom title alone', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/move.xml', 'Move') }, T1);

        await updateSubscription(testDb.db, reader, subscription.id, { customTitle: 'Mine' }, T1);

        const moved = await updateSubscription(testDb.db, reader, subscription.id, { categoryId: design }, T1);

        expect(moved).toMatchObject({ categoryId: design, customTitle: 'Mine' });

        const uncategorized = await updateSubscription(testDb.db, reader, subscription.id, { categoryId: null }, T1);

        expect(uncategorized).toMatchObject({ categoryId: null, customTitle: 'Mine' });
    });

    test('sets and clears the layout, and moving a feed keeps it', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/layout.xml', 'Layout') }, T1);

        expect(subscription.layout).toBeNull();
        expect(await updateSubscription(testDb.db, reader, subscription.id, { layout: 'cards' }, T1)).toMatchObject({ layout: 'cards' });
        expect(await updateSubscription(testDb.db, reader, subscription.id, { categoryId: design }, T1)).toMatchObject({ categoryId: design, layout: 'cards' });
        expect((await listSubscriptions(testDb.db, reader, T1))[0]?.layout).toBe('cards');
        expect(await updateSubscription(testDb.db, reader, subscription.id, { layout: null }, T1)).toMatchObject({ layout: null });
    });

    test('subscribing again after unsubscribing starts with no layout', async () => {
        const reader = await newUser(testDb.db);
        const url = serveFeed('/again.xml', 'Again');
        const { subscription } = await subscribe(testDb.db, reader, { url }, T1);

        await updateSubscription(testDb.db, reader, subscription.id, { layout: 'list' }, T1);
        await removeSubscriptions(testDb.db, reader, [subscription.id]);

        expect((await subscribe(testDb.db, reader, { url }, T1)).subscription.layout).toBeNull();
    });
});

describe('only the owner can touch a subscription', () => {
    test("another reader can't rename or move it (404 subscription_not_found), and it stays unchanged", async () => {
        const owner = await newUser(testDb.db);
        const intruder = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, owner, { url: serveFeed('/owned.xml', 'Owned') }, T1);

        const renaming = await httpErrorFrom(updateSubscription(testDb.db, intruder, subscription.id, { customTitle: 'Mine now' }, T1));
        const moving = await httpErrorFrom(updateSubscription(testDb.db, intruder, subscription.id, { categoryId: null }, T1));

        expect(renaming).toMatchObject({ status: 404, code: 'subscription_not_found' });
        expect(moving).toMatchObject({ status: 404, code: 'subscription_not_found' });
        expect(await subscriptionRowsOf(owner)).toEqual([expect.objectContaining({ id: subscription.id, customTitle: null })]);
    });

    test('an id that matches no subscription → 404 subscription_not_found for update', async () => {
        const reader = await newUser(testDb.db);

        expect(await httpErrorFrom(updateSubscription(testDb.db, reader, SAMPLE_UUID, { customTitle: 'X' }, T1))).toMatchObject({ status: 404, code: 'subscription_not_found' });
    });

    test("a reader can't subscribe into another reader's category (404 category_not_found), and nothing is fetched", async () => {
        const othersCategory = await newCategory(testDb.db, await newUser(testDb.db), 'Private');
        const reader = await newUser(testDb.db);
        const url = serveFeed('/sneaky.xml', 'Sneaky');

        const err = await httpErrorFrom(subscribe(testDb.db, reader, { url, categoryId: othersCategory }, T1));

        expect(err).toMatchObject({ status: 404, code: 'category_not_found' });
        expect(server.hits['/sneaky.xml']).toBeUndefined();
        expect(await subscriptionRowsOf(reader)).toEqual([]);
    });

    test("a reader can't move their own subscription into another reader's category, and it stays where it was", async () => {
        const othersCategory = await newCategory(testDb.db, await newUser(testDb.db), 'Private');
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveFeed('/mine.xml', 'Mine') }, T1);

        const err = await httpErrorFrom(updateSubscription(testDb.db, reader, subscription.id, { categoryId: othersCategory }, T1));

        expect(err).toMatchObject({ status: 404, code: 'category_not_found' });

        const [row] = await subscriptionRowsOf(reader);

        expect(row?.categoryId).toBeNull();
    });

    test('each reader lists only their own subscriptions, even when they follow the same feed', async () => {
        const ada = await newUser(testDb.db);
        const grace = await newUser(testDb.db);
        const url = serveFeed('/shared.xml', 'Shared');
        const { subscription: adas } = await subscribe(testDb.db, ada, { url }, T1);
        const { subscription: graces } = await subscribe(testDb.db, grace, { url }, T1);

        await subscribe(testDb.db, grace, { url: serveFeed('/graces.xml', 'Only Grace') }, T1);

        expect(adas.feedId).toBe(graces.feedId);
        expect((await listSubscriptions(testDb.db, ada, T1)).map((subscription) => subscription.id)).toEqual([adas.id]);
        expect(await listSubscriptions(testDb.db, grace, T1)).toHaveLength(2);

        const [stored] = await testDb.db
            .select()
            .from(subscriptions)
            .where(and(eq(subscriptions.userId, ada), eq(subscriptions.feedId, adas.feedId)));

        expect(stored?.id).toBe(adas.id);
    });
});

describe('a new subscription starts with its newest articles unread', () => {
    // Serves `count` items dated a day apart (item-1 newest) and returns the feed's URL.
    function serveDatedFeed(path: string, count: number): string {
        const entries = Array.from({ length: count }, (_, index) => {
            const day = new Date(T1.getTime() - index * DAY_MS).toUTCString();

            return `<item><guid>item-${index + 1}</guid><title>Item ${index + 1}</title><link>https://site.example/${index + 1}</link><pubDate>${day}</pubDate></item>`;
        });

        server.serve(path, `<?xml version="1.0"?><rss version="2.0"><channel><title>Dated</title><link>https://site.example/</link>${entries.join('')}</channel></rss>`);

        return `${server.url}${path}`;
    }

    // The titles of the reader's unread items in that feed, newest first.
    async function unreadTitles(userId: string, feedId: string): Promise<string[]> {
        const rows = await testDb.db.execute<{ title: string }>(sql`
            select ${items.title} as title from ${items}
            join ${subscriptions} on ${subscriptions.feedId} = ${items.feedId} and ${subscriptions.userId} = ${userId}
            left join item_read_states s on s.item_id = ${items.id} and s.user_id = ${userId}
            where ${items.feedId} = ${feedId}
              and not coalesce(s.is_read, ${subscriptions.readCutoff} is not null and ${items.firstSeenAt} < ${subscriptions.readCutoff})
            order by ${items.sortAt} desc`);

        return rows.rows.map((row) => row.title);
    }

    test('a feed with more than 10 articles: only the newest 10 are unread', async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveDatedFeed('/twelve.xml', 12) }, T1);

        expect(await unreadTitles(reader, subscription.feedId)).toEqual(Array.from({ length: 10 }, (_, index) => `Item ${index + 1}`));
    });

    test('a feed with fewer than 10 articles: all of them are unread', async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveDatedFeed('/four.xml', 4) }, T1);

        expect(await unreadTitles(reader, subscription.feedId)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4']);
    });

    test('a feed another reader already follows: the new reader gets the newest 10 too', async () => {
        const url = serveDatedFeed('/shared.xml', 12);
        const first = await newUser(testDb.db);
        const second = await newUser(testDb.db);

        await subscribe(testDb.db, first, { url }, T1);

        const { subscription } = await subscribe(testDb.db, second, { url }, after(MINUTE_MS));

        expect(await unreadTitles(second, subscription.feedId)).toHaveLength(10);
    });

    test('articles the feed publishes after the subscribe are unread', async () => {
        const reader = await newUser(testDb.db);
        const { subscription } = await subscribe(testDb.db, reader, { url: serveDatedFeed('/later.xml', 12) }, T1);

        await testDb.db.insert(items).values({ feedId: subscription.feedId, guid: 'later', title: 'Later', url: 'https://site.example/later', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'later' });

        expect(await unreadTitles(reader, subscription.feedId)).toContain('Later');
    });
});
