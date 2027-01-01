// The icon pass against an in-memory Postgres (PGlite) and a local site serving PNGs made with sharp: which candidate
// wins, what gets skipped, when a stored icon is kept or removed, and which feeds a pass claims.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import express, { type Request, type Response } from 'express';
import { eq, isNull, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { feedIcons, feeds, starterFeeds, subscriptions } from '../../../src/db/schema';
import { prepareIcon } from '../../../src/lib/images/process';
import { refreshDueIcons } from '../../../src/modules/images/images.icons';
import { newFeed, newUser, uniqueSlug } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';
import { startTestServer } from '../../helpers/test-server';

type Route = (req: Request, res: Response) => void;

const DAY_MS = 24 * 60 * 60 * 1000;
const DOWN = 'http://127.0.0.1:1';

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let server: Awaited<ReturnType<typeof startTestServer>>;
// Each test sets the site's routes; anything else answers 404.
const routes = new Map<string, Route>();
const hits: string[] = [];

beforeAll(async () => {
    testDb = await createTestDb();

    const app = express();

    app.use((req, res) => {
        hits.push(req.path);

        const route = routes.get(req.path);

        if (route)
            route(req, res);
        else
            res.status(404).end();
    });
    server = await startTestServer(app);
});

afterAll(async () => {
    await server.close();
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table feeds, users cascade`);
    routes.clear();
    hits.length = 0;
});

// A PNG of one colour.
function png(width: number, height: number, red = 200): Promise<Buffer> {
    return sharp({ create: { width, height, channels: 3, background: { r: red, g: 40, b: 40 } } })
        .png()
        .toBuffer();
}

// A 180×180 PNG with nothing to see: all white, or see-through.
function emptyPng(kind: 'white' | 'see-through'): Promise<Buffer> {
    return sharp({ create: { width: 180, height: 180, channels: 4, background: kind === 'white' ? '#ffffff' : 'transparent' } })
        .png()
        .toBuffer();
}

function serveBytes(path: string, bytes: Buffer) {
    routes.set(path, (_req, res) => {
        res.type('png').send(bytes);
    });
}

function serveStatus(path: string, status: number) {
    routes.set(path, (_req, res) => {
        res.status(status).end();
    });
}

async function servePng(path: string, width: number, height: number, red?: number): Promise<Buffer> {
    const bytes = await png(width, height, red);

    serveBytes(path, bytes);

    return bytes;
}

// The site's home page, with these tags in its head.
function serveHome(head = '') {
    routes.set('/', (_req, res) => {
        res.type('html').send(`<html><head>${head}</head><body></body></html>`);
    });
}

async function hashOf(bytes: Buffer): Promise<string> {
    return (await prepareIcon(bytes))!.hash;
}

// A feed on the local site that one reader follows.
async function followedFeed(values: Partial<typeof feeds.$inferInsert> = {}): Promise<string> {
    const feedId = await newFeed(testDb.db, { url: `${server.url}/feed/${crypto.randomUUID()}.xml`, siteUrl: server.url, ...values });

    await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: await newUser(testDb.db), feedId });

    return feedId;
}

async function feedRow(feedId: string) {
    const [row] = await testDb.db.select().from(feeds).where(eq(feeds.id, feedId));

    return row!;
}

async function iconRow(feedId: string) {
    const [row] = await testDb.db.select().from(feedIcons).where(eq(feedIcons.feedId, feedId));

    return row;
}

// Makes the feed due again, as if its last check was 8 days ago.
async function makeDue(feedId: string) {
    await testDb.db
        .update(feeds)
        .set({ iconCheckedAt: new Date(Date.now() - 8 * DAY_MS) })
        .where(eq(feeds.id, feedId));
}

// A feed whose icon (a 64×64 favicon) is already stored, due for its next check.
async function feedWithIcon(values: Partial<typeof feeds.$inferInsert> = {}): Promise<{ feedId: string; hash: string }> {
    const feedId = await followedFeed(values);
    const hash = await hashOf(await servePng('/favicon.ico', 64, 64));

    expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });
    await makeDue(feedId);
    routes.clear();

    return { feedId, hash };
}

describe('a feed whose icon the catalogue names', () => {
    const url = () => `${server.url}/feed.xml`;
    const catalogueIcons = () => new Map([[url(), `${server.url}/official.png`]]);

    test("takes that icon and doesn't ask the site", async () => {
        const feedId = await followedFeed({ url: url() });

        serveHome('<link rel="icon" href="/a.png" sizes="192x192">');
        await servePng('/a.png', 192, 192, 20);

        const hash = await hashOf(await servePng('/official.png', 512, 512, 120));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBe(hash);
        expect(hits).toEqual(['/official.png']);
    });

    test('searches the site as usual when that icon is gone', async () => {
        const feedId = await followedFeed({ url: url() });

        serveHome('<link rel="icon" href="/a.png" sizes="192x192">');

        const hash = await hashOf(await servePng('/a.png', 192, 192, 20));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });

    test("keeps the stored icon when that icon can't be fetched right now", async () => {
        const feedId = await followedFeed({ url: url() });
        const hash = await hashOf(await servePng('/official.png', 512, 512, 120));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });
        await makeDue(feedId);
        serveStatus('/official.png', 503);
        await servePng('/favicon.ico', 16, 16, 20);
        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });

    test.each([
        ['is refused (403)', () => serveStatus('/official.png', 403)],
        ['is over 1 MB', () => serveBytes('/official.png', Buffer.alloc(2 * 1024 * 1024))],
    ])("takes the site's icon over the stored one when that icon %s: trying again won't help", async (_, breakIcon) => {
        const feedId = await followedFeed({ url: url() });

        await servePng('/official.png', 512, 512, 120);
        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });
        await makeDue(feedId);
        breakIcon();
        serveHome('<link rel="icon" href="/a.png" sizes="192x192">');

        const hash = await hashOf(await servePng('/a.png', 192, 192, 20));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });

    test.each([
        ['has no icons', () => serveHome()],
        ['only has a 16 px favicon', () => servePng('/favicon.ico', 16, 16, 20)],
    ])('keeps the stored icon when that icon is refused (403) and the site %s: a refusal is no proof', async (_, serveSite) => {
        const feedId = await followedFeed({ url: url() });
        const hash = await hashOf(await servePng('/official.png', 512, 512, 120));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });
        await makeDue(feedId);
        serveHome();
        await serveSite();
        serveStatus('/official.png', 403);
        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect(hits).toContain('/favicon.ico');
        expect((await feedRow(feedId)).iconHash).toBe(hash);
        expect(await iconRow(feedId)).toBeDefined();
    });

    test('removes the stored icon when that icon is gone (404) and the site has none', async () => {
        const feedId = await followedFeed({ url: url() });

        await servePng('/official.png', 512, 512, 120);
        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });
        await makeDue(feedId);
        routes.delete('/official.png');
        serveHome();
        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBeNull();
        expect(await iconRow(feedId)).toBeUndefined();
    });

    test('searches the site when nothing is stored and that icon answers 503', async () => {
        const feedId = await followedFeed({ url: url() });

        serveStatus('/official.png', 503);
        serveHome();

        const hash = await hashOf(await servePng('/favicon.ico', 64, 64, 20));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });

    test.each(['white', 'see-through'] as const)('searches the site when that icon is all %s', async (kind) => {
        const feedId = await followedFeed({ url: url() });

        serveBytes('/official.png', await emptyPng(kind));
        serveHome();

        const hash = await hashOf(await servePng('/favicon.ico', 64, 64, 20));

        await refreshDueIcons(testDb.db, { catalogueIcons: catalogueIcons() });

        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });
});

describe('finding the icon', () => {
    test('stores the declared apple-touch-icon', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="apple-touch-icon" href="/touch.png" sizes="180x180">');
        await servePng('/touch.png', 180, 180);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });

        const icon = await iconRow(feedId);

        expect(await sharp(icon!.image).metadata()).toMatchObject({ format: 'webp', width: 96, height: 96 });
        expect((await feedRow(feedId)).iconHash).toMatch(/^[0-9a-f]{16}$/);
    });

    test("uses the root homepage's icons when site_url is a deeper page with none", async () => {
        const feedId = await followedFeed({ siteUrl: `${server.url}/feed/rss/` });

        routes.set('/feed/rss/', (_req, res) => {
            res.type('xml').send('<rss version="2.0"><channel></channel></rss>');
        });
        serveHome('<link rel="apple-touch-icon" href="/touch.png" sizes="180x180">');
        await servePng('/touch.png', 180, 180);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });
        expect((await feedRow(feedId)).iconHash).toMatch(/^[0-9a-f]{16}$/);
    });

    test("doesn't fetch the root when the site page already declares icons", async () => {
        await followedFeed({ siteUrl: `${server.url}/blog/` });

        routes.set('/blog/', (_req, res) => {
            res.type('html').send('<html><head><link rel="apple-touch-icon" href="/touch.png"></head></html>');
        });
        await servePng('/touch.png', 180, 180);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });
        expect(hits.filter((path) => path === '/')).toHaveLength(0);
    });

    test('a malformed site_url still tries the feed image and the pass does not reject', async () => {
        const feedId = await followedFeed({ siteUrl: 'not a url', imageUrl: `${server.url}/logo.png` });

        await servePng('/logo.png', 128, 128);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });
        expect((await feedRow(feedId)).iconHash).toMatch(/^[0-9a-f]{16}$/);
    });

    test('a sharp icon beats a smaller one listed before it, and ends the search', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="icon" href="/small.png" sizes="48x48"><link rel="icon" href="/touch.png">');
        await servePng('/small.png', 48, 48, 10);

        const touch = await servePng('/touch.png', 152, 152);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(touch));
        expect(hits).not.toContain('/favicon.ico');
    });

    test('tries /apple-touch-icon.png when the page declares nothing sharp', async () => {
        const feedId = await followedFeed();

        serveHome();
        await servePng('/favicon.ico', 48, 48, 10);

        const touch = await servePng('/apple-touch-icon.png', 180, 180);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(touch));
    });

    test('keeps the largest icon when none is sharp', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="icon" href="/small.png">');
        await servePng('/small.png', 32, 32, 10);

        const favicon = await servePng('/favicon.ico', 64, 64);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(favicon));
    });

    test('falls back to /favicon.ico, then the feed image', async () => {
        const feedId = await followedFeed({ imageUrl: `${server.url}/logo.png` });

        serveHome();

        const logo = await servePng('/logo.png', 64, 64, 10);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(logo));

        const favicon = await servePng('/favicon.ico', 48, 48, 250);

        await makeDue(feedId);
        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(favicon));
    });

    test('a 16×16 favicon is stored', async () => {
        const feedId = await followedFeed();

        serveHome();

        const favicon = await servePng('/favicon.ico', 16, 16);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(favicon));
    });

    test("a feed's proper-size image beats a 16×16 favicon", async () => {
        const feedId = await followedFeed({ imageUrl: `${server.url}/logo.png` });

        serveHome();
        await servePng('/favicon.ico', 16, 16);

        const logo = await servePng('/logo.png', 144, 144);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(logo));
    });

    test("uses the feed URL's origin when site_url can't be reached (a feed naming an internal host)", async () => {
        const feedId = await followedFeed({ siteUrl: DOWN });

        serveHome('<link rel="icon" href="/mark.png">');

        const mark = await servePng('/mark.png', 64, 64);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(mark));
    });

    test('a 4:1 feed image is skipped', async () => {
        const feedId = await followedFeed({ imageUrl: `${server.url}/banner.png` });

        serveHome();
        await servePng('/banner.png', 400, 100);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 0 });
        expect(hits).toContain('/banner.png');
        expect(await iconRow(feedId)).toBeUndefined();
    });

    test('a broken first candidate falls through to the next', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="icon" href="/broken.png" sizes="192x192"><link rel="icon" href="/good.png" sizes="64x64">');
        routes.set('/broken.png', (_req, res) => {
            res.type('png').send('<html>not an icon</html>');
        });

        const good = await servePng('/good.png', 64, 64);

        await refreshDueIcons(testDb.db);
        expect(hits).toContain('/broken.png');
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(good));
    });

    test.each(['white', 'see-through'] as const)('an all %s first candidate is not stored; the next one is', async (kind) => {
        const feedId = await followedFeed();

        serveHome('<link rel="icon" href="/empty.png" sizes="192x192"><link rel="icon" href="/good.png" sizes="64x64">');
        serveBytes('/empty.png', await emptyPng(kind));

        const good = await servePng('/good.png', 64, 64);

        await refreshDueIcons(testDb.db);
        expect(hits).toContain('/empty.png');
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(good));
    });

    test('a candidate over 1 MB is skipped and health is unchanged', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="icon" href="/huge.png">');
        routes.set('/huge.png', (_req, res) => {
            res.type('png').send(Buffer.alloc(2 * 1024 * 1024));
        });

        const favicon = await servePng('/favicon.ico', 64, 64);

        await refreshDueIcons(testDb.db);
        expect(await feedRow(feedId)).toMatchObject({ iconHash: await hashOf(favicon), consecutiveFailures: 0, lastErrorCode: null });
    });

    test('a declared icon that redirects to a private address is refused', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="icon" href="/icon.png">');
        routes.set('/icon.png', (_req, res) => {
            res.redirect(302, 'http://10.0.0.1/icon.png');
        });

        const favicon = await servePng('/favicon.ico', 64, 64);
        const startedAt = Date.now();

        await refreshDueIcons(testDb.db);
        // Refused at once, not left to the 500 ms fetch timeout.
        expect(Date.now() - startedAt).toBeLessThan(300);
        expect(hits).toContain('/icon.png');
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(favicon));
    });

    test("uses the feed URL's origin when site_url is null", async () => {
        const feedId = await followedFeed({ siteUrl: null });

        serveHome('<link rel="icon" href="/mark.png">');

        const mark = await servePng('/mark.png', 64, 64);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(mark));
    });
});

describe('keeping or removing a stored icon', () => {
    test('keeps the old icon when the site is down', async () => {
        const { feedId, hash } = await feedWithIcon();

        await testDb.db.update(feeds).set({ siteUrl: DOWN }).where(eq(feeds.id, feedId));

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 0 });
        expect((await feedRow(feedId)).iconHash).toBe(hash);
        expect(await iconRow(feedId)).toBeDefined();
    });

    test('keeps the old icon when the home page fails but a feed image is tiny', async () => {
        const { feedId, hash } = await feedWithIcon({ imageUrl: `${server.url}/tiny.png` });

        serveStatus('/', 500);
        await servePng('/tiny.png', 16, 16, 20);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(hash);
        expect(await iconRow(feedId)).toBeDefined();
    });

    test('a failing root page keeps a stored icon', async () => {
        const { feedId, hash } = await feedWithIcon({ imageUrl: `${server.url}/tiny.png` });

        await testDb.db
            .update(feeds)
            .set({ siteUrl: `${server.url}/feed/rss/` })
            .where(eq(feeds.id, feedId));
        routes.set('/feed/rss/', (_req, res) => {
            res.type('xml').send('<rss version="2.0"><channel></channel></rss>');
        });
        serveStatus('/', 500);
        await servePng('/tiny.png', 16, 16, 20);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(hash);
        expect(await iconRow(feedId)).toBeDefined();
    });

    test('one failed request never swaps a sharp icon for a tiny favicon', async () => {
        const feedId = await followedFeed();

        serveHome('<link rel="apple-touch-icon" href="/touch.png" sizes="180x180">');

        const hash = await hashOf(await servePng('/touch.png', 180, 180));

        await refreshDueIcons(testDb.db);
        await makeDue(feedId);
        serveStatus('/touch.png', 503);
        await servePng('/favicon.ico', 16, 16, 20);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 0 });
        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });

    test('a sharp new icon replaces the old one even when another request failed', async () => {
        const { feedId } = await feedWithIcon();

        serveStatus('/', 500);

        const touch = await servePng('/apple-touch-icon.png', 180, 180, 20);

        await refreshDueIcons(testDb.db);
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(touch));
    });

    test('removes the icon when the site now offers none', async () => {
        const { feedId } = await feedWithIcon({ imageUrl: `${server.url}/gone.png` });

        serveHome();
        await servePng('/favicon.ico', 15, 15);

        await refreshDueIcons(testDb.db);
        expect(hits).toContain('/gone.png');
        expect((await feedRow(feedId)).iconHash).toBeNull();
        expect(await iconRow(feedId)).toBeUndefined();
    });

    test('never changes feed health', async () => {
        const feedId = await followedFeed({ siteUrl: DOWN, consecutiveFailures: 2, lastErrorCode: 'timeout' });

        await refreshDueIcons(testDb.db);
        expect(await feedRow(feedId)).toMatchObject({ consecutiveFailures: 2, lastErrorCode: 'timeout' });
    });
});

describe('failures', () => {
    test("feeds whose store fails don't stop the rest; the pass rejects once at the end", async () => {
        const icon = await png(64, 64);

        serveHome();

        // Three feeds are deleted while their icons download, so storing each breaks the foreign key. With one failure
        // per worker, a worker that died on its first error would leave the last feed unchecked.
        for (const name of ['a', 'b', 'c']) {
            const feedId = await followedFeed({ imageUrl: `${server.url}/${name}.png` });

            routes.set(`/${name}.png`, async (_req, res) => {
                await testDb.db.delete(subscriptions).where(eq(subscriptions.feedId, feedId));
                await testDb.db.delete(feeds).where(eq(feeds.id, feedId));
                res.type('png').send(icon);
            });
        }

        // Checked before, so it's claimed last and taken after the three failures.
        const last = await followedFeed({ imageUrl: `${server.url}/last.png`, iconCheckedAt: new Date(Date.now() - 8 * DAY_MS) });

        await servePng('/last.png', 64, 64);

        await expect(refreshDueIcons(testDb.db)).rejects.toThrow();
        expect(await iconRow(last)).toBeDefined();
    });
});

describe('which feeds a pass claims', () => {
    test('claims a catalogue feed nobody follows', async () => {
        const feedId = await newFeed(testDb.db, { siteUrl: server.url });

        await testDb.db.insert(starterFeeds).values({ feedId, categoryId: 'design', title: 'Design', position: 0 });
        serveHome();

        const icon = await servePng('/favicon.ico', 64, 64);

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 1, stored: 1 });
        expect((await feedRow(feedId)).iconHash).toBe(await hashOf(icon));
    });

    test('skips feeds checked within 7 days and feeds neither followed nor in the catalogue', async () => {
        const recent = await followedFeed({ iconCheckedAt: new Date(Date.now() - 3 * DAY_MS) });
        const orphan = await newFeed(testDb.db, { siteUrl: server.url });

        expect(await refreshDueIcons(testDb.db)).toEqual({ checked: 0, stored: 0 });
        expect(hits).toEqual([]);
        expect((await feedRow(orphan)).iconCheckedAt).toBeNull();
        expect((await feedRow(recent)).iconCheckedAt!.getTime()).toBeLessThan(Date.now() - DAY_MS);
    });

    test('skips feeds another server is claiming', async () => {
        await followedFeed();
        testDb.queries.length = 0;
        await refreshDueIcons(testDb.db);

        expect(testDb.queries[0]).toContain('for update skip locked');
    });

    test('claims at most limit feeds', async () => {
        for (let i = 0; i < 3; i++)
            await followedFeed();

        expect((await refreshDueIcons(testDb.db, { limit: 2 })).checked).toBe(2);
    });

    test('stops when isStopping turns true', async () => {
        for (let i = 0; i < 5; i++)
            await followedFeed();

        let calls = 0;
        // False for the check before the claim and the first worker's check (workers start in turn, synchronously), true
        // from then on: the other two workers never take a feed.
        const result = await refreshDueIcons(testDb.db, { isStopping: () => ++calls > 2 });

        expect(result.checked).toBe(1);
        // The one it was on and the four it never got to are due at once, not in a week.
        expect(await testDb.db.$count(feeds, isNull(feeds.iconCheckedAt))).toBe(5);
        expect((await refreshDueIcons(testDb.db)).checked).toBe(5);
    });

    test('a feed without an icon whose site was down is looked at again after a day, not a week', async () => {
        const feedId = await followedFeed();
        const now = Date.now();

        serveStatus('/', 503);
        serveStatus('/apple-touch-icon.png', 503);
        serveStatus('/favicon.ico', 503);
        expect(await refreshDueIcons(testDb.db, { now: new Date(now) })).toEqual({ checked: 1, stored: 0 });

        await servePng('/favicon.ico', 64, 64);
        expect((await refreshDueIcons(testDb.db, { now: new Date(now + DAY_MS / 2) })).checked).toBe(0);
        expect(await refreshDueIcons(testDb.db, { now: new Date(now + DAY_MS + 1) })).toEqual({ checked: 1, stored: 1 });
        expect((await feedRow(feedId)).iconHash).not.toBeNull();
    });

    test('a site that answered and has none is looked at again after a week', async () => {
        await followedFeed();
        serveHome();

        const now = Date.now();

        expect((await refreshDueIcons(testDb.db, { now: new Date(now) })).checked).toBe(1);
        expect((await refreshDueIcons(testDb.db, { now: new Date(now + 2 * DAY_MS) })).checked).toBe(0);
    });

    test('a feed without an icon whose search a stop cut short is due at once', async () => {
        await followedFeed();
        serveHome();
        hits.length = 0;

        await refreshDueIcons(testDb.db, { isStopping: () => hits.length > 0 });

        expect(await testDb.db.$count(feeds, isNull(feeds.iconCheckedAt))).toBe(1);
    });

    test('told to stop while it reads a page, it asks for nothing more and keeps the stored icon', async () => {
        const { feedId, hash } = await feedWithIcon();

        await testDb.db
            .update(feeds)
            .set({ siteUrl: `${server.url}/blog/` })
            .where(eq(feeds.id, feedId));
        routes.set('/blog/', (_req, res) => {
            res.type('html').send('<html><head></head></html>');
        });
        serveHome();
        hits.length = 0;

        await refreshDueIcons(testDb.db, { isStopping: () => hits.length > 0 });

        expect(hits).toEqual(['/blog/']);
        expect((await feedRow(feedId)).iconHash).toBe(hash);
    });

    test('claims nothing when the pass starts after its deadline', async () => {
        const feedId = await followedFeed();

        expect(await refreshDueIcons(testDb.db, { deadline: Date.now() - 1 })).toEqual({ checked: 0, stored: 0 });
        expect((await feedRow(feedId)).iconCheckedAt).toBeNull();
    });
});
