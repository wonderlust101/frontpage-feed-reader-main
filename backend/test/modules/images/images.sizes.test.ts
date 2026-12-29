// The sizes of article pictures against an in-memory Postgres (PGlite): remembered when a picture is made, and found again
// for an article whose feed gave none.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test';
import sharp from 'sharp';
import type { Database } from '../../../src/db';
import { imageSizes } from '../../../src/db/schema';
import { hashSource, readImageSizes, rememberImageSize } from '../../../src/modules/images/images.sizes';
import { recordOutput } from '../../helpers/output';
import { createTestDb } from '../../helpers/test-db';

const PHOTO = 'https://pics.example/photo.jpg?w=2000&h=1000';
let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(() => testDb.close());

beforeEach(async () => {
    await testDb.db.delete(imageSizes);
});

afterEach(() => {
    mock.restore();
});

function webp(width: number, height: number): Promise<Buffer> {
    return sharp({ create: { width, height, channels: 3, background: '#c83030' } }).webp().toBuffer();
}

const failing = (message: string) => () => {
    throw new Error(message);
};

const stored = () => testDb.db.select().from(imageSizes);

describe('rememberImageSize', () => {
    test('keeps the size once, and the new one when the picture changed', async () => {
        await rememberImageSize(testDb.db, PHOTO, await webp(800, 400));
        await rememberImageSize(testDb.db, PHOTO, await webp(800, 400));
        expect(await stored()).toEqual([{ sourceHash: hashSource(PHOTO), width: 800, height: 400 }]);

        await rememberImageSize(testDb.db, PHOTO, await webp(300, 900));
        expect(await stored()).toEqual([{ sourceHash: hashSource(PHOTO), width: 300, height: 900 }]);
    });

    test('an animation has the size of one frame', async () => {
        const frames = await Promise.all([1, 2, 3].map(() => webp(64, 48)));
        const animation = await sharp(frames, { join: { animated: true } }).webp().toBuffer();

        await rememberImageSize(testDb.db, PHOTO, animation);

        expect(await stored()).toMatchObject([{ width: 64, height: 48 }]);
    });

    test('a database that is down is logged, and never stops the picture', async () => {
        const output = recordOutput();
        const down = { insert: failing('connection refused') } as unknown as Database;

        await rememberImageSize(down, PHOTO, await webp(10, 10));

        expect(output.logged.join('\n')).toContain('connection refused');
        expect(output.logged.join('\n')).not.toContain('pics.example');
    });
});

describe('readImageSizes', () => {
    test("finds the pictures of an article that came without a size, by the article's own address for them", async () => {
        await rememberImageSize(testDb.db, PHOTO, await webp(800, 400));
        await rememberImageSize(testDb.db, 'https://pics.example/sized.jpg', await webp(10, 10));

        const html = `<p>Text</p><img src="${PHOTO.replace('&', '&amp;')}" alt="A photo" /><img src="https://pics.example/sized.jpg" width="640" height="480" /><img src="https://pics.example/new.jpg" />`;

        expect([...await readImageSizes(testDb.db, html)]).toEqual([[PHOTO, { width: 800, height: 400 }]]);
    });

    test('an article without such a picture asks the database nothing', async () => {
        const noDb = { select: failing('asked') } as unknown as Database;

        expect((await readImageSizes(noDb, '<p>Words</p><img src="https://pics.example/a.jpg" width="640" height="480" />')).size).toBe(0);
    });

    test('hostile HTML is scanned in no time', async () => {
        const started = performance.now();

        await readImageSizes(testDb.db, '<img '.repeat(200_000));

        expect(performance.now() - started).toBeLessThan(500);
    });
});
