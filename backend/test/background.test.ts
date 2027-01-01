// The background loop against an in-memory Postgres (PGlite) and the fake feed server: bursts follow each other, one job's failure
// never stops the next, and stopping waits for what is running.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import express from 'express';
import { startBackgroundJobs } from '../src/background';
import { logger } from '../src/config/logger';
import { feeds, subscriptions } from '../src/db/schema';
import { startFeedServer } from './helpers/feed-server';
import { newFeed, newUser, uniqueSlug } from './helpers/factories';
import { createTestDb } from './helpers/test-db';
import { startTestServer } from './helpers/test-server';

const MINUTE_MS = 60 * 1000;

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

// A feed at `path` on the fake server that one reader follows, due at `nextFetchAt`.
async function followedFeed(path: string, nextFetchAt: Date): Promise<string> {
    const feedId = await newFeed(testDb.db, { url: `${server.url}${path}`, nextFetchAt });
    const userId = await newUser(testDb.db);

    await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId, feedId });

    return feedId;
}

async function feedRow(feedId: string) {
    const [row] = await testDb.db.select().from(feeds).where(eq(feeds.id, feedId));

    return row!;
}

describe('startBackgroundJobs', () => {
    test('runs a burst at once, and the next one tickMs after it ends', async () => {
        const first = await followedFeed('/feed.xml', new Date());
        const jobs = startBackgroundJobs(testDb.db, { tickMs: 30 });

        try {
            await waitFor(async () => (await feedRow(first)).lastSuccessAt !== null);

            const second = await followedFeed('/cached.xml', new Date());

            await waitFor(async () => (await feedRow(second)).lastSuccessAt !== null);
        } finally {
            await jobs.stop();
        }
    });

    test('stop() waits for the burst in progress, and no burst starts after it', async () => {
        const slow = await followedFeed('/slow', new Date());
        const before = server.hits['/slow'] ?? 0;
        const jobs = startBackgroundJobs(testDb.db, { tickMs: 20 });

        // The burst is fetching /slow, which only fails when the 500 ms test timeout passes.
        await waitFor(() => (server.hits['/slow'] ?? 0) > before);
        await jobs.stop();

        expect((await feedRow(slow)).lastErrorCode).toBe('timeout');

        const hitsAfterStop = server.hits['/feed.xml'] ?? 0;

        await followedFeed('/feed.xml', new Date());
        await Bun.sleep(100);

        expect(server.hits['/feed.xml'] ?? 0).toBe(hitsAfterStop);
    });

    test('a burst ends by deleting the feeds nobody has had for 30 days', async () => {
        const unused = await newFeed(testDb.db, { updatedAt: new Date(Date.now() - 31 * 24 * 60 * MINUTE_MS) });
        const followed = await followedFeed('/feed.xml', new Date());

        // The icon pass has nothing to look for.
        await testDb.db.update(feeds).set({ iconCheckedAt: new Date() }).where(eq(feeds.id, followed));

        const jobs = startBackgroundJobs(testDb.db, { tickMs: 60 * MINUTE_MS });

        try {
            await waitFor(async () => (await feedRow(unused)) === undefined);
        } finally {
            await jobs.stop();
        }

        expect((await feedRow(followed)).lastSuccessAt).not.toBeNull();
    });

    test("a failing clean-up doesn't fail the burst", async () => {
        const logged = spyOn(logger, 'error');
        const closedDb = await createTestDb();

        await closedDb.close();

        const jobs = startBackgroundJobs(closedDb.db, { tickMs: 60_000 });

        await waitFor(() => logged.mock.calls.some((call) => call[1] === 'Deleting unused feeds failed'));
        await expect(jobs.stop()).resolves.toBeUndefined();
    });

    test("a failing icon pass doesn't fail the burst", async () => {
        const logged = spyOn(logger, 'error');
        const closedDb = await createTestDb();

        await closedDb.close();

        const jobs = startBackgroundJobs(closedDb.db, { tickMs: 60_000 });

        await waitFor(() => logged.mock.calls.some((call) => call[1] === 'Icon refresh failed'));
        await expect(jobs.stop()).resolves.toBeUndefined();
    });

    test("a failing page summary pass doesn't fail the burst either", async () => {
        const logged = spyOn(logger, 'error');
        const closedDb = await createTestDb();

        await closedDb.close();

        const jobs = startBackgroundJobs(closedDb.db, { tickMs: 60_000 });

        await waitFor(() => logged.mock.calls.some((call) => call[1] === 'Page summary pass failed'));
        await expect(jobs.stop()).resolves.toBeUndefined();
    });

    test('stop() resolves promptly during an icon pass', async () => {
        const app = express();
        let homeRequested = false;

        // Every page answers after 2 s, long past the 500 ms test timeout: going on to /favicon.ico would cost another 500 ms.
        app.use((_req, res) => {
            homeRequested = true;
            setTimeout(() => res.send('<html></html>'), 2_000);
        });

        const site = await startTestServer(app);
        // Not due in this burst, so the refresh doesn't replace its site_url.
        const feedId = await followedFeed('/feed.xml', new Date(Date.now() + 120 * MINUTE_MS));

        await testDb.db.update(feeds).set({ siteUrl: site.url }).where(eq(feeds.id, feedId));

        const jobs = startBackgroundJobs(testDb.db, { tickMs: 60 * MINUTE_MS });

        try {
            await waitFor(() => homeRequested);

            const stoppedAt = Date.now();

            await jobs.stop();
            // One fetch timeout (500 ms), not two: no candidate is tried once stopping.
            expect(Date.now() - stoppedAt).toBeLessThan(900);
        } finally {
            await jobs.stop();
            await site.close();
        }
    });
});

// Polls `condition` every 10 ms until it holds; fails the test after 2 s.
async function waitFor(condition: () => boolean | Promise<boolean>) {
    const deadline = Date.now() + 2_000;

    while (!(await condition())) {
        if (Date.now() > deadline)
            throw new Error('Timed out waiting for the condition');

        await Bun.sleep(10);
    }
}
