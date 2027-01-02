// The image routes through the real app (createApp on PGlite) and a local image server: stored icons, signed thumbnail
// and full-image links, what is cached or remembered as missing, and how a source's failures are answered.

import { afterAll, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import sharp from 'sharp';
import { feedIcons, imageThumbnails } from '../../../src/db/schema';
import { iconLink, proxiedLink, type ProxiedKind } from '../../../src/modules/images/images.links';
import { newFeed } from '../../helpers/factories';
import { startTestApp, type TestApp } from '../../helpers/test-app';
import { startTestServer } from '../../helpers/test-server';

type Route = (req: ExpressRequest, res: ExpressResponse) => void;

const ICON_HASH = '0123456789abcdef';

let app: TestApp;
let images: Awaited<ReturnType<typeof startTestServer>>;
let png: Buffer;
// Each test serves its own paths (thumbnails and missing images are remembered across tests); others answer 404.
const routes = new Map<string, Route>();
const hits = new Map<string, number>();

beforeAll(async () => {
    app = await startTestApp();
    png = await sharp({ create: { width: 1200, height: 600, channels: 3, background: '#c83030' } })
        .png()
        .toBuffer();

    const server = express();

    server.use((req, res) => {
        hits.set(req.path, (hits.get(req.path) ?? 0) + 1);

        const route = routes.get(req.path);

        if (route)
            route(req, res);
        else
            res.status(404).end();
    });
    images = await startTestServer(server);
});

afterAll(async () => {
    await images.close();
    await app.close();
});

function servePng(path: string) {
    routes.set(path, (_req, res) => {
        res.type('png').send(png);
    });
}

// Requests an absolute API link (built on AUTH_URL) from the test app.
function get(link: string) {
    const { pathname, search } = new URL(link);

    return fetch(`${app.url}${pathname}${search}`);
}

function getProxied(kind: ProxiedKind, path: string) {
    return get(proxiedLink(kind, `${images.url}${path}`)!);
}

// The status one visitor's browser gets for an outside picture, whatever its address.
async function view(visitor: string, kind: ProxiedKind, url: string): Promise<number> {
    const { pathname, search } = new URL(proxiedLink(kind, url)!);

    return (await fetch(`${app.url}${pathname}${search}`, { headers: { 'X-Real-IP': visitor } })).status;
}

async function storedThumbnails(): Promise<number> {
    return (await app.db.select().from(imageThumbnails)).length;
}

async function expectError(res: Response, status: number, code: string) {
    expect(res.status).toBe(status);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(code);
}

describe('GET /api/images/icons/:feedId/:hash', () => {
    test('is not held to the 300 per minute limit of thumbnails and full images', async () => {
        const statuses = new Set<number>();

        for (let i = 0; i < 301; i++)
            statuses.add((await fetch(`${app.url}/api/images/icons/missing/${ICON_HASH}`)).status);

        expect(statuses.has(429)).toBe(false);
    });

    test('serves a stored icon with immutable caching and CORP cross-origin, with no sign-in', async () => {
        const feedId = await newFeed(app.db, { iconHash: ICON_HASH });

        await app.db.insert(feedIcons).values({ feedId, image: Buffer.from('webp bytes') });

        const res = await get(iconLink(feedId, ICON_HASH)!);

        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toBe('image/webp');
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
        expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
        expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('webp bytes');
    });

    test('a stale hash answers 404', async () => {
        const feedId = await newFeed(app.db, { iconHash: ICON_HASH });

        await app.db.insert(feedIcons).values({ feedId, image: Buffer.from('webp bytes') });

        await expectError(await get(iconLink(feedId, 'fedcba9876543210')!), 404, 'image_not_found');
    });

    test('a malformed feed id or hash answers 404, not 500', async () => {
        await expectError(await fetch(`${app.url}/api/images/icons/nope/${ICON_HASH}`), 404, 'image_not_found');
        await expectError(await fetch(`${app.url}/api/images/icons/${crypto.randomUUID()}/x`), 404, 'image_not_found');
    });
});

describe('GET /api/images/thumbnail', () => {
    test('a thumbnail link serves a 640-wide WebP and stores it; the second request does not fetch again', async () => {
        servePng('/thumb.png');

        const first = await getProxied('thumbnail', '/thumb.png');

        expect(first.status).toBe(200);
        expect(first.headers.get('Content-Type')).toBe('image/webp');
        expect(first.headers.get('Cache-Control')).toBe('public, max-age=604800');
        expect(first.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');

        const meta = await sharp(Buffer.from(await first.arrayBuffer())).metadata();

        expect(meta).toMatchObject({ format: 'webp', width: 640 });

        expect((await getProxied('thumbnail', '/thumb.png')).status).toBe(200);
        expect(hits.get('/thumb.png')).toBe(1);
    });

    test('a changed signature answers 404 and fetches nothing', async () => {
        servePng('/forged.png');

        const link = new URL(proxiedLink('thumbnail', `${images.url}/forged.png`)!);

        link.searchParams.set('sig', 'a'.repeat(22));
        await expectError(await get(link.href), 404, 'image_not_found');
        expect(hits.get('/forged.png')).toBeUndefined();
    });

    test('two requests at once for a new thumbnail both succeed', async () => {
        servePng('/race.png');

        const before = await storedThumbnails();
        const answers = await Promise.all([getProxied('thumbnail', '/race.png'), getProxied('thumbnail', '/race.png')]);

        expect(answers.map((res) => res.status)).toEqual([200, 200]);
        expect(await storedThumbnails()).toBe(before + 1);
    });

    test('one visitor’s slow pictures, from any number of sites, leave room for somebody else’s', async () => {
        routes.set('/hangs.png', () => {});
        servePng('/alive.png');

        // One server under three names: three hosts to the limits, two downloads each.
        const sites = ['127.0.0.1', 'localhost', 'localhost.'].map((host) => images.url.replace('127.0.0.1', host));
        const slow = Promise.all(sites.flatMap((site) => [1, 2].map((n) => view('203.0.113.1', 'full', `${site}/hangs.png?n=${n}`))));

        await Bun.sleep(50);
        // Without room for it, it would come after all six gave up; with it, two of them are still waiting for a place.
        expect(await Promise.race([slow, view('203.0.113.2', 'thumbnail', `${sites[2]}/alive.png`)])).toBe(200);
        await slow;
    });

    test('one visitor’s slow drawings leave room for somebody else’s', async () => {
        // Slow to draw for its size: every mask is drawn over the whole picture.
        const mask = '<mask id="m"><rect width="6000" height="6000" fill="#fff"/></mask>';
        const slowSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="6000" height="6000">${mask}${'<rect width="6000" height="6000" mask="url(#m)"/>'.repeat(40)}</svg>`;

        routes.set('/slow.svg', (_req, res) => void res.type('svg').send(slowSvg));
        routes.set('/quick.svg', (_req, res) => void res.type('svg').send('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'));

        const slow = Promise.all([1, 2, 3, 4].map((n) => view('203.0.113.1', 'full', `${images.url}/slow.svg?n=${n}`)));

        await Bun.sleep(300);
        expect(await Promise.race([slow, view('203.0.113.2', 'thumbnail', `${images.url}/quick.svg`)])).toBe(200);
        await slow;
    }, 20_000);

    test('a redirect to a private address is refused before it is followed', async () => {
        routes.set('/hop.png', (_req, res) => {
            res.redirect(302, 'http://10.0.0.1/x.png');
        });

        await expectError(await getProxied('thumbnail', '/hop.png'), 400, 'blocked_url');
        // Only the first hop reached a server: the agent refuses the private address before connecting.
        expect(hits.get('/hop.png')).toBe(1);
        expect(hits.get('/x.png')).toBeUndefined();
    });

    test('a 404 source answers 404 and is remembered', async () => {
        await expectError(await getProxied('thumbnail', '/gone.png'), 404, 'image_not_found');
        await expectError(await getProxied('thumbnail', '/gone.png'), 404, 'image_not_found');
        expect(hits.get('/gone.png')).toBe(1);
    });

    test('a 410 source answers 404 and is remembered', async () => {
        routes.set('/removed.png', (_req, res) => {
            res.status(410).end();
        });

        await expectError(await getProxied('thumbnail', '/removed.png'), 404, 'image_not_found');
        await expectError(await getProxied('thumbnail', '/removed.png'), 404, 'image_not_found');
        expect(hits.get('/removed.png')).toBe(1);
    });

    test("a 403 source answers 404 but isn't remembered", async () => {
        routes.set('/private.png', (_req, res) => {
            res.status(403).end();
        });

        await expectError(await getProxied('thumbnail', '/private.png'), 404, 'image_not_found');
        await expectError(await getProxied('thumbnail', '/private.png'), 404, 'image_not_found');
        expect(hits.get('/private.png')).toBe(2);
    });

    test("a 429 source isn't remembered", async () => {
        routes.set('/busy.png', (_req, res) => {
            res.status(429).end();
        });

        await expectError(await getProxied('thumbnail', '/busy.png'), 502, 'http_4xx');
        await expectError(await getProxied('thumbnail', '/busy.png'), 502, 'http_4xx');
        expect(hits.get('/busy.png')).toBe(2);
    });

    test('a source that is not an image answers 422 and is remembered', async () => {
        routes.set('/page.png', (_req, res) => {
            res.type('html').send('<html></html>');
        });

        await expectError(await getProxied('thumbnail', '/page.png'), 422, 'not_an_image');
        await expectError(await getProxied('thumbnail', '/page.png'), 404, 'image_not_found');
        expect(hits.get('/page.png')).toBe(1);
    });

    // Without a length, a download that is cut off looks like one that is over.
    test('a source that may have been cut off is asked for again after 30 seconds', async () => {
        routes.set('/cut.png', (_req, res) => {
            res.socket!.end(Buffer.concat([Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nConnection: close\r\n\r\n'), png.subarray(0, 60)]));
        });

        await expectError(await getProxied('thumbnail', '/cut.png'), 422, 'not_an_image');
        await expectError(await getProxied('thumbnail', '/cut.png'), 404, 'image_not_found');
        servePng('/cut.png');
        setSystemTime(Date.now() + 31_000);

        const status = (await getProxied('thumbnail', '/cut.png')).status;

        setSystemTime();
        expect([status, hits.get('/cut.png')]).toEqual([200, 2]);
    });

    test('a too-large source is remembered', async () => {
        const big = Buffer.alloc(10 * 1024 * 1024 + 1);

        routes.set('/big-remembered.png', (_req, res) => {
            res.type('png').send(big);
        });

        await expectError(await getProxied('thumbnail', '/big-remembered.png'), 422, 'too_large');
        await expectError(await getProxied('thumbnail', '/big-remembered.png'), 404, 'image_not_found');
        expect(hits.get('/big-remembered.png')).toBe(1);
    });

    // It may be back in a moment, so it is asked again each time.
    test('a source whose server fails answers 502, and is not remembered as missing', async () => {
        routes.set('/down.png', (_req, res) => {
            res.status(500).end();
        });

        await expectError(await getProxied('thumbnail', '/down.png'), 502, 'http_5xx');
        servePng('/down.png');
        expect((await getProxied('thumbnail', '/down.png')).status).toBe(200);
        expect(hits.get('/down.png')).toBe(2);
    });
});

describe('GET /api/images/full', () => {
    test('a full image is served and not stored', async () => {
        servePng('/full.png');

        const before = await storedThumbnails();
        const res = await getProxied('full', '/full.png');

        expect(res.status).toBe(200);
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=604800');
        expect(await sharp(Buffer.from(await res.arrayBuffer())).metadata()).toMatchObject({ format: 'webp', width: 1200 });
        expect(await storedThumbnails()).toBe(before);
    });
});

describe('GET /api/images/still', () => {
    test('still returns one frame of an animated GIF as WebP', async () => {
        const blue = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#3030c0' } })
            .png()
            .toBuffer();
        const frames = await sharp([png, blue, png], { join: { animated: true } })
            .gif()
            .toBuffer();

        routes.set('/anim.gif', (_req, res) => {
            res.type('gif').send(frames);
        });

        const full = await getProxied('full', '/anim.gif');
        const still = await getProxied('still', '/anim.gif');

        expect(await sharp(Buffer.from(await full.arrayBuffer()), { animated: true }).metadata()).toMatchObject({ pages: 3 });
        expect(still.status).toBe(200);
        expect((await sharp(Buffer.from(await still.arrayBuffer()), { animated: true }).metadata()).pages ?? 1).toBe(1);
    });

    test('still refuses a full-kind signature', async () => {
        servePng('/still-forged.png');

        const link = new URL(proxiedLink('full', `${images.url}/still-forged.png`)!);

        await expectError(await fetch(`${app.url}/api/images/still${link.search}`), 404, 'image_not_found');
        expect(hits.get('/still-forged.png')).toBeUndefined();
    });

    // Last in the file: it uses up the per-IP quota that every image route shares.
    test('still shares the image rate limit', async () => {
        const statuses = new Set<number>();

        for (let i = 0; i < 301; i++)
            statuses.add((await fetch(`${app.url}/api/images/still`)).status);

        expect(statuses.has(429)).toBe(true);
    });
});
