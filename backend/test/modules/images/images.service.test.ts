// The thumbnail cache against an in-memory Postgres (PGlite) and a local image server: the size cap evicts the least
// recently viewed first, a hit refreshes last_viewed_at at most once a day, and a 320 px copy is stored apart.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import express from 'express';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { imageThumbnails } from '../../../src/db/schema';
import { prepareThumbnail } from '../../../src/lib/images/process';
import { readThumbnail } from '../../../src/modules/images/images.service';
import { createTestDb } from '../../helpers/test-db';
import { startTestServer } from '../../helpers/test-server';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-08T12:00:00Z');

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let server: Awaited<ReturnType<typeof startTestServer>>;
let png: Buffer;

beforeAll(async () => {
    testDb = await createTestDb();

    png = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#c83030' } })
        .png()
        .toBuffer();

    const app = express();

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
