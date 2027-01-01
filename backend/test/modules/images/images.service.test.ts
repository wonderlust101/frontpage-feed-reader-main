// The thumbnail cache against an in-memory Postgres (PGlite) and a local image server: the size cap evicts the least
// recently viewed first, a hit refreshes last_viewed_at at most once a day, and a 320 px copy is stored apart.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { createHash } from 'node:crypto';
import express from 'express';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { env } from '../../../src/config/env';
import type { Database } from '../../../src/db';
import { imageSizes, imageThumbnails } from '../../../src/db/schema';
import { prepareThumbnail } from '../../../src/lib/images/process';
import { readFullImage, readThumbnail } from '../../../src/modules/images/images.service';
import { httpErrorFrom } from '../../helpers/errors';
import { createTestDb } from '../../helpers/test-db';
import { startTestServer } from '../../helpers/test-server';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-08T12:00:00Z');

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let server: Awaited<ReturnType<typeof startTestServer>>;
let png: Buffer;
// Requests to pictures that never answer.
const hits: string[] = [];
// Whether /drops closes every connection without an answer.
let isDropping = false;

beforeAll(async () => {
    testDb = await createTestDb();

    png = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#c83030' } })
        .png()
        .toBuffer();

    const app = express();

    app.get('/hangs/{*path}', (req) => {
        hits.push(req.path);
    });
    app.get('/drops/{*path}', (_req, res, next) => {
        if (isDropping)
            res.socket?.destroy();
        else
            next();
    });
    // A second of drawing in a few kilobytes: every mask is drawn over the whole picture.
    app.get('/slow-drawing/{*path}', (_req, res) => {
        const mask = '<mask id="m"><rect width="6000" height="6000" fill="#fff"/></mask>';

        res.type('svg').send(`<svg xmlns="http://www.w3.org/2000/svg" width="6000" height="6000">${mask}${'<rect width="6000" height="6000" mask="url(#m)"/>'.repeat(400)}</svg>`);
    });
    app.get('/{*path}', (_req, res) => {
        res.type('png').send(png);
    });
    server = await startTestServer(app);
});

afterAll(async () => {
    await server.close();
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.delete(imageThumbnails);
    hits.length = 0;
});

afterEach(() => {
    setSystemTime();
});

function hashOf(url: string): string {
    return createHash('sha256').update(url).digest('hex');
}

async function storeThumbnail(url: string, byteSize: number, lastViewedAt: Date) {
    await testDb.db.insert(imageThumbnails).values({ sourceHash: hashOf(url), image: Buffer.alloc(byteSize), byteSize, lastViewedAt });
}

async function storedHashes(): Promise<string[]> {
    const rows = await testDb.db.select({ sourceHash: imageThumbnails.sourceHash }).from(imageThumbnails);

    return rows.map((row) => row.sourceHash).sort();
}

describe('readThumbnail', () => {
    test('evicts the least recently viewed past the cap', async () => {
        const oldest = `${server.url}/oldest.png`;
        const older = `${server.url}/older.png`;
        const fresh = `${server.url}/fresh.png`;

        await storeThumbnail(oldest, 100, new Date(NOW.getTime() - 3 * DAY_MS));
        await storeThumbnail(older, 100, new Date(NOW.getTime() - 2 * DAY_MS));

        const size = (await prepareThumbnail(png)).byteLength;

        // Room for the new thumbnail and one of the 100-byte rows: the older survives, the oldest goes.
        await readThumbnail(testDb.db, fresh, { now: NOW, capBytes: size + 150 });
        expect(await storedHashes()).toEqual([hashOf(fresh), hashOf(older)].sort());
    });

    test('a hit refreshes last_viewed_at only when it is over a day old', async () => {
        const url = `${server.url}/seen.png`;
        const hourAgo = new Date(NOW.getTime() - 60 * 60 * 1000);

        await storeThumbnail(url, 10, hourAgo);
        await readThumbnail(testDb.db, url, { now: NOW });

        const [kept] = await testDb.db.select().from(imageThumbnails).where(eq(imageThumbnails.sourceHash, hashOf(url)));

        expect(kept!.lastViewedAt).toEqual(hourAgo);

        await readThumbnail(testDb.db, url, { now: new Date(NOW.getTime() + DAY_MS) });

        const [touched] = await testDb.db.select().from(imageThumbnails).where(eq(imageThumbnails.sourceHash, hashOf(url)));

        expect(touched!.lastViewedAt).toEqual(new Date(NOW.getTime() + DAY_MS));
    });

    test('width 320 makes a 320 px copy, stored apart from the 640 px one', async () => {
        const url = `${server.url}/both.png`;
        const large = await readThumbnail(testDb.db, url, { now: NOW });
        const small = await readThumbnail(testDb.db, url, { now: NOW, width: 320 });

        expect((await sharp(large).metadata()).width).toBe(640);
        expect((await sharp(small).metadata()).width).toBe(320);
        expect(await storedHashes()).toEqual([hashOf(url), hashOf(`${url}\n320`)].sort());
    });
});

describe('a host that stops answering', () => {
    test('holds up its own pictures only', async () => {
        const dead = Array.from({ length: 8 }, (_, i) => httpErrorFrom(readFullImage(testDb.db, `${server.url}/hangs/${i}.png`, { still: false })));

        await Bun.sleep(20);

        const started = performance.now();

        // The same server by its other name: another host to the limit.
        await readFullImage(testDb.db, server.url.replace('127.0.0.1', 'localhost') + '/alive.png', { still: false });
        expect(performance.now() - started).toBeLessThan(env.FEED_FETCH_TIMEOUT_MS / 2);

        expect(new Set((await Promise.all(dead)).map((err) => err.code))).toEqual(new Set(['timeout']));
    }, 20_000);

    test('isn’t asked for the same picture again for half a minute, then it is', async () => {
        const url = `${server.url}/hangs/again.png`;

        expect((await httpErrorFrom(readFullImage(testDb.db, url, { still: false }))).code).toBe('timeout');
        expect((await httpErrorFrom(readFullImage(testDb.db, url, { still: false }))).code).toBe('image_not_found');
        expect(hits).toHaveLength(1);

        setSystemTime(new Date(Date.now() + 31_000));
        expect((await httpErrorFrom(readFullImage(testDb.db, url, { still: false }))).code).toBe('timeout');
        expect(hits).toHaveLength(2);
    });
});

describe('drawings that take long', () => {
    test('hold up each other, never a photo', async () => {
        const ended: string[] = [];
        const photo = `${server.url}/photo.png`;
        const read = (url: string) => readThumbnail(testDb.db, url, { now: NOW }).finally(() => ended.push(url));
        // More than one host's share of the downloads: a drawing gives its place back before it is drawn.
        const drawings = [1, 2, 3].map((name) => read(`${server.url}/slow-drawing/${name}`));

        await Bun.sleep(100);
        await read(photo);
        expect(ended).toEqual([photo]);

        await Promise.all(drawings);
    }, 20_000);
});

describe('readFullImage', () => {
    // A dropped connection, on our side or theirs: Try Again must be able to work.
    test('a picture whose connection dropped is asked for again at once', async () => {
        const url = `${server.url}/drops/once.png`;

        isDropping = true;
        expect((await httpErrorFrom(readFullImage(testDb.db, url, { still: false }))).code).toBe('network');
        isDropping = false;
        expect((await sharp(await readFullImage(testDb.db, url, { still: false })).metadata()).width).toBe(800);
    });

    test('a picture never waits for the database to note its size', async () => {
        const stuck = { insert: () => ({ values: () => ({ onConflictDoUpdate: () => new Promise(() => {}) }) }) } as unknown as Database;

        expect((await sharp(await readFullImage(stuck, `${server.url}/fast.png`, { still: false })).metadata()).width).toBe(800);
    });

    test.each([[false], [true]])('remembers the size the picture is sent in (still: %p)', async (still) => {
        const url = `${server.url}/wide-${still}.png`;

        await readFullImage(testDb.db, url, { still });

        const stored = () => testDb.db.select().from(imageSizes).where(eq(imageSizes.sourceHash, hashOf(url)));
        let rows = await stored();

        // Written after the picture is sent.
        for (let i = 0; i < 100 && rows.length === 0; i++) {
            await Bun.sleep(10);
            rows = await stored();
        }

        expect(rows).toEqual([{ sourceHash: hashOf(url), width: 800, height: 400 }]);
    });
});
