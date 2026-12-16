// Reading an item's page for its full article, against a local site: the cache, shared fetches and every way to fail.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import express, { type Request, type Response } from 'express';
import { hostLimiter } from '../../../src/modules/feeds/feeds.fetch';
import { DOWNLOAD_TIME_LIMIT_MS, PARSE_TIME_LIMIT_MS, createPageArticleReader } from '../../../src/modules/items/items.article';
import { startTestServer } from '../../helpers/test-server';

type Route = (req: Request, res: Response) => void;

const MINUTE_MS = 60 * 1000;
const ARTICLE = Array.from({ length: 6 }, (_, index) => `<p>Paragraph ${index + 1} of the full article, which the feed only sent the opening of, carries on here.</p>`).join('');

let server: Awaited<ReturnType<typeof startTestServer>>;
const routes = new Map<string, Route>();
const hits: string[] = [];

beforeAll(async () => {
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
});

beforeEach(() => {
    routes.clear();
    hits.length = 0;
});

afterEach(() => {
    // A test's own spies (a busy host) must not leak into the next.
    spyOn(hostLimiter, 'acquire').mockRestore();
});

function serveArticle(path: string, article = ARTICLE) {
    routes.set(path, (_req, res) => {
        res.type('html').send(`<!doctype html><html><head><title>Story</title></head><body><nav><a href="/">Home</a></nav><article><h1>Story</h1>${article}</article></body></html>`);
    });
}

const item = (path: string, id = crypto.randomUUID()) => ({ id, url: `${server.url}${path}`, contentHtml: '<p>The opening.</p>' });

describe('the page article reader', () => {
    test('reads the article from the page, and a second open is served from the cache', async () => {
        const reader = createPageArticleReader();
        const story = item('/story');

        serveArticle('/story');

        const first = await reader.read(story);
        const second = await reader.read(story);

        expect(first).toContain('Paragraph 6 of the full article');
        expect(first).not.toContain('Home');
        expect(second).toBe(first);
        expect(hits).toEqual(['/story']);
    });

    test('two readers opening the same article at once share one fetch', async () => {
        const reader = createPageArticleReader();
        const story = item('/story');

        serveArticle('/story');

        const [a, b] = await Promise.all([reader.read(story), reader.read(story)]);

        expect(a).toBe(b);
        expect(hits).toEqual(['/story']);
    });

    test('a refused page gives no article, and is not asked again until the failure expires', async () => {
        let now = Date.now();
        const reader = createPageArticleReader({ now: () => now });
        const story = item('/blocked');

        routes.set('/blocked', (_req, res) => res.status(403).end());

        expect(await reader.read(story)).toBeNull();
        expect(await reader.read(story)).toBeNull();
        expect(hits).toEqual(['/blocked']);

        now += 31 * MINUTE_MS;
        await reader.read(story);

        expect(hits).toEqual(['/blocked', '/blocked']);
    });

    test('an article is kept for 6 hours', async () => {
        let now = Date.now();
        const reader = createPageArticleReader({ now: () => now });
        const story = item('/story');

        serveArticle('/story');
        await reader.read(story);
        now += 5 * 60 * MINUTE_MS;
        await reader.read(story);

        expect(hits).toEqual(['/story']);

        now += 2 * 60 * MINUTE_MS;
        await reader.read(story);

        expect(hits).toEqual(['/story', '/story']);
    });

    test('past the size cap the least recently read article is dropped first, not the oldest', async () => {
        const [a, b, c] = [item('/a'), item('/b'), item('/c')];

        for (const path of ['/a', '/b', '/c'])
            serveArticle(path);

        // Room for two entries (article and key), not three.
        const entry = ((await createPageArticleReader().read(a))?.length ?? 0) + `${a.id} ${a.url}`.length;
        const reader = createPageArticleReader({ cacheMaxChars: entry * 2 + 10 });

        hits.length = 0;
        await reader.read(a);
        await reader.read(b);
        await reader.read(a);
        await reader.read(c);
        await reader.read(a);

        expect(hits).toEqual(['/a', '/b', '/c']);

        await reader.read(b);

        expect(hits).toEqual(['/a', '/b', '/c', '/b']);
    });

    test('a slow or down site (5xx) is tried again after a minute, not half an hour', async () => {
        let now = Date.now();
        const reader = createPageArticleReader({ now: () => now });
        const story = item('/down');

        routes.set('/down', (_req, res) => res.status(503).end());

        expect(await reader.read(story)).toBeNull();
        await reader.read(story);
        expect(hits).toEqual(['/down']);

        now += 2 * MINUTE_MS;
        await reader.read(story);

        expect(hits).toEqual(['/down', '/down']);
    });

    test('a page that parses slowly (thousands of unclosed tags) is stopped at the parse limit, without blocking the server', async () => {
        const reader = createPageArticleReader();

        serveArticle('/hostile', `${'<div>'.repeat(4_000)}${ARTICLE}`);

        let ticks = 0;
        const ticker = setInterval(() => ticks++, 50);
        const started = Date.now();
        const article = await reader.read(item('/hostile'));
        const took = Date.now() - started;

        clearInterval(ticker);

        expect(article).toBeNull();
        expect(took).toBeLessThan(DOWNLOAD_TIME_LIMIT_MS + PARSE_TIME_LIMIT_MS);
        // The main thread kept running: about one tick every 50 ms.
        expect(ticks).toBeGreaterThan(took / 50 / 2);
    }, 10_000);

    test('a page too big to parse gives no article', async () => {
        const reader = createPageArticleReader();

        serveArticle('/huge', `${ARTICLE}<div>${'<p>filler text that keeps going</p>'.repeat(45_000)}</div>`);

        const started = Date.now();

        expect(await reader.read(item('/huge'))).toBeNull();
        expect(Date.now() - started).toBeLessThan(1_000);
    });

    test('a page that is not HTML, or not on the web, is never read as an article', async () => {
        const reader = createPageArticleReader();

        routes.set('/file.pdf', (_req, res) => res.type('application/pdf').send('%PDF-1.7'));

        expect(await reader.read(item('/file.pdf'))).toBeNull();
        expect(await reader.read({ id: crypto.randomUUID(), url: 'mailto:someone@example.test', contentHtml: '' })).toBeNull();
        expect(await reader.read({ id: crypto.randomUUID(), url: null, contentHtml: '' })).toBeNull();
        expect(hits).toEqual(['/file.pdf']);
    });

    test('a busy host gives the preview now, and is tried again on the next open', async () => {
        const reader = createPageArticleReader();
        const story = item('/story');

        serveArticle('/story');
        spyOn(hostLimiter, 'acquire').mockResolvedValueOnce(null);

        expect(await reader.read(story)).toBeNull();
        expect(hits).toEqual([]);
        expect(await reader.read(story)).toContain('Paragraph 1');
    });

    test('a slow page gives up within the time limit', async () => {
        const reader = createPageArticleReader();

        routes.set('/slow', () => {
            // Never answers.
        });

        const started = Date.now();

        expect(await reader.read(item('/slow'))).toBeNull();
        expect(Date.now() - started).toBeLessThan(DOWNLOAD_TIME_LIMIT_MS + 500);
    }, DOWNLOAD_TIME_LIMIT_MS + 2_000);
});
