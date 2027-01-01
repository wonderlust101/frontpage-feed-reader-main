// The page summary pass against an in-memory Postgres (PGlite) and a local site serving article pages: which items it claims,
// what it writes, and what it leaves alone.
import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import express, { type Request, type Response } from 'express';
import { eq, sql } from 'drizzle-orm';
import { feeds, items, subscriptions } from '../../../src/db/schema';
import { hostLimiter } from '../../../src/modules/feeds/feeds.fetch';
import { BLURB_MAX_AGE_DAYS, PAGE_READ_BYTES, fillDueBlurbs } from '../../../src/modules/feeds/feeds.blurbs';
import { newFeed, newUser, uniqueSlug } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';
import { startTestServer } from '../../helpers/test-server';

type Route = (req: Request, res: Response) => void;

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date();

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let server: Awaited<ReturnType<typeof startTestServer>>;
// Each test sets the site's pages; anything else answers 404.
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

// An article page whose head holds these tags.
function servePage(path: string, head: string, body = '') {
    routes.set(path, (_req, res) => {
        res.type('html').send(`<!doctype html><html><head><title>Article</title>${head}</head><body>${body}</body></html>`);
    });
}

const og = (text: string) => `<meta property="og:description" content="${text}">`;

// A feed one reader follows (or nobody, when `followed` is false).
async function feedOf(followed = true): Promise<string> {
    const feedId = await newFeed(testDb.db, { url: `${server.url}/feed/${crypto.randomUUID()}.xml`, siteUrl: server.url });

    if (followed)
        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: await newUser(testDb.db), feedId });

    return feedId;
}

// An item of the feed linking to `path` on the local site, with no summary unless given.
async function itemOf(feedId: string, path: string | null, values: Partial<typeof items.$inferInsert> = {}): Promise<string> {
    const [row] = await testDb.db
        .insert(items)
        .values({
            feedId,
            guid: crypto.randomUUID(),
            url: path === null ? null : `${server.url}${path}`,
            title: 'An article',
            summary: '',
            contentHtml: '',
            hasFullContent: false,
            contentHash: 'h',
            ...values,
        })
        .returning({ id: items.id });

    return row!.id;
}

async function itemRow(id: string) {
    const [row] = await testDb.db.select().from(items).where(eq(items.id, id));

    return row!;
}

describe('filling summaries', () => {
    test("an item without a summary gets its page's Open Graph description", async () => {
        const id = await itemOf(await feedOf(), '/a');

        servePage('/a', og('What the article is about.'));

        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 1, filled: 1 });
        expect(await itemRow(id)).toMatchObject({ summary: 'What the article is about.', pageCheckedAt: NOW });
    });

    test('the description is cleaned like a feed summary: entities decoded, boilerplate dropped', async () => {
        const id = await itemOf(await feedOf(), '/a');

        servePage('/a', og('Tom &amp;amp; Jerry. Read more'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('Tom & Jerry.');
    });

    test('a hostile description is stored as plain text, never markup', async () => {
        const id = await itemOf(await feedOf(), '/a');

        servePage('/a', og('&lt;script&gt;alert(1)&lt;/script&gt;Safe &lt;b&gt;text&lt;/b&gt;'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('Safe text');
    });

    test('a page bigger than the read limit is read only up to it, and its head still counts', async () => {
        const id = await itemOf(await feedOf(), '/big');

        servePage('/big', og('Found in the head.'), 'x'.repeat(PAGE_READ_BYTES * 2));

        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 1, filled: 1 });
        expect((await itemRow(id)).summary).toBe('Found in the head.');
    });
});

describe('pages that give nothing', () => {
    test.each([
        ['a page with no description', () => servePage('/a', '<meta name="viewport" content="width=device-width">')],
        ['a missing page (404)', () => {}],
        ['a page that is not HTML', () => routes.set('/a', (_req, res) => void res.type('png').send(Buffer.from([0x89, 0x50, 0x4e, 0x47])))],
    ])('%s: the item keeps its title only, is stamped, and is never read again', async (_name, serve) => {
        const id = await itemOf(await feedOf(), '/a');

        serve();

        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 1, filled: 0 });
        expect(await itemRow(id)).toMatchObject({ summary: '', pageCheckedAt: NOW });
        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 0, filled: 0 });
        expect(hits.filter((path) => path === '/a')).toHaveLength(1);
    });

    test('a busy host leaves the item for the next pass', async () => {
        const id = await itemOf(await feedOf(), '/a');
        const acquire = spyOn(hostLimiter, 'acquire').mockResolvedValue(null);

        try {
            expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 0, filled: 0 });
        } finally {
            acquire.mockRestore();
        }

        expect((await itemRow(id)).pageCheckedAt).toBeNull();
    });
});

describe('which items a pass claims', () => {
    test('skips items with a summary, no link, already checked, older than 7 days, or in feeds nobody follows', async () => {
        const feedId = await feedOf();
        const skipped = [
            await itemOf(feedId, '/a', { summary: 'The feed gave one.' }),
            await itemOf(feedId, null),
            await itemOf(feedId, '/a', { pageCheckedAt: new Date(NOW.getTime() - DAY_MS) }),
            await itemOf(feedId, '/a', { firstSeenAt: new Date(NOW.getTime() - (BLURB_MAX_AGE_DAYS + 1) * DAY_MS) }),
            await itemOf(await feedOf(false), '/a'),
        ];

        servePage('/a', og('Should not be read.'));

        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 0, filled: 0 });
        expect(hits).toEqual([]);
        expect((await Promise.all(skipped.map(itemRow))).map((row) => row.summary)).toEqual(['The feed gave one.', '', '', '', '']);
    });

    test('claims at most limit items, newest first', async () => {
        const feedId = await feedOf();
        const older = await itemOf(feedId, '/old', { firstSeenAt: new Date(NOW.getTime() - DAY_MS) });
        const newer = await itemOf(feedId, '/new');

        servePage('/old', og('Old.'));
        servePage('/new', og('New.'));

        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 1, filled: 1 });
        expect([(await itemRow(newer)).summary, (await itemRow(older)).summary]).toEqual(['New.', '']);
    });

    // PGlite runs one query at a time, so this proves the stamp, not SKIP LOCKED itself.
    test('two passes at once never read the same page', async () => {
        const feedId = await feedOf();

        for (let i = 0; i < 6; i++)
            await itemOf(feedId, `/p${i}`);

        for (let i = 0; i < 6; i++)
            servePage(`/p${i}`, og(`Page ${i}.`));

        const [first, second] = await Promise.all([fillDueBlurbs(testDb.db, { now: NOW }), fillDueBlurbs(testDb.db, { now: NOW })]);

        expect(first.checked + second.checked).toBe(6);
        expect(new Set(hits).size).toBe(hits.length);
    });

    test('a claim skips articles another server is claiming', async () => {
        await itemOf(await feedOf(), '/claimed');
        testDb.queries.length = 0;
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect(testDb.queries[0]).toContain('for update skip locked');
    });

    test("a description repeated across a feed's pages is the site's tagline: taken off, remembered, never stored again", async () => {
        const feedId = await feedOf();
        const day = (n: number) => ({ firstSeenAt: new Date(NOW.getTime() - n * DAY_MS) });
        const first = await itemOf(feedId, '/t1', day(3));
        const second = await itemOf(feedId, '/t2', day(2));
        const third = await itemOf(feedId, '/t3', day(1));

        for (const path of ['/t1', '/t2', '/t3'])
            servePage(path, og('We are on a journey to advance open source.'));

        // One item a pass, newest first: t3 is stored; t2 finds t3's copy, so t3 is cleared and due again; t3 is read again
        // and meets the remembered tagline; t1 meets it too. The pages have no first paragraph to fall back on.
        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 1, filled: 1 });

        for (let pass = 0; pass < 3; pass++)
            expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 1, filled: 0 });

        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 0, filled: 0 });

        for (const id of [first, second, third])
            expect((await itemRow(id)).summary).toBe('');

        const [feed] = await testDb.db.select({ pageTagline: feeds.pageTagline }).from(feeds).where(eq(feeds.id, feedId));

        expect(feed?.pageTagline).toBe('We are on a journey to advance open source.');
    });

    test('a description that only names the author and the site is not a summary', async () => {
        const id = await itemOf(await feedOf(), '/byline');

        servePage('/byline', og('A Blog post by IBM Granite on Hugging Face'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('');
    });

    test('a description that only repeats the title is not a summary', async () => {
        const id = await itemOf(await feedOf(), '/title', { title: 'UnitedHealth restructures its pharmacy unit' });

        servePage('/title', og('UnitedHealth restructures its pharmacy unit'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('');
    });

    test.each(['Nature - UnitedHealth restructures its pharmacy unit', 'UnitedHealth restructures its pharmacy unit | The Verge'])(
        'a description that is the title with the site name around it is not a summary ("%s")',
        async (description) => {
            const id = await itemOf(await feedOf(), '/site-title', { title: 'UnitedHealth restructures its pharmacy unit' });

            servePage('/site-title', og(description));
            await fillDueBlurbs(testDb.db, { now: NOW });

            expect((await itemRow(id)).summary).toBe('');
        },
    );

    test.each([
        'UnitedHealth restructures its pharmacy unit: what changes for patients',
        'UnitedHealth restructures its pharmacy unit - and 2,000 jobs move to Ohio next year',
    ])('a description that adds a subtitle or a sentence to the title is kept ("%s")', async (description) => {
        const id = await itemOf(await feedOf(), '/subtitle', { title: 'UnitedHealth restructures its pharmacy unit' });

        servePage('/subtitle', og(description));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe(description);
    });

    test('a description that starts with the title is kept whole: the title is its subject', async () => {
        const id = await itemOf(await feedOf(), '/lead', { title: 'Gemini Titanium' });

        servePage('/lead', og('Gemini Titanium is our frontier model for cyber defense.'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('Gemini Titanium is our frontier model for cyber defense.');
    });

    test("GitHub's own sentence is dropped, the repository's description kept", async () => {
        const id = await itemOf(await feedOf(), '/repo');

        servePage('/repo', og('A tiny database for the browser. Contribute to acme/tinydb development by creating an account on GitHub.'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('A tiny database for the browser.');
    });

    test('no feed takes more than 10 items of a pass', async () => {
        const busyFeed = await feedOf();
        const quietFeed = await feedOf();

        for (let i = 0; i < 12; i++)
            await itemOf(busyFeed, `/busy${i}`);

        await itemOf(quietFeed, '/quiet', { firstSeenAt: new Date(NOW.getTime() - DAY_MS) });

        expect((await fillDueBlurbs(testDb.db, { now: NOW })).checked).toBe(11);
        expect(hits).toContain('/quiet');
    });

    test('items the pass stopped before are left for the next pass, not lost', async () => {
        const feedId = await feedOf();

        for (let i = 0; i < 6; i++) {
            await itemOf(feedId, `/p${i}`);
            servePage(`/p${i}`, og(`Page ${i}.`));
        }

        let reads = 0;
        // The pass stops as soon as one page has been read.
        const first = await fillDueBlurbs(testDb.db, { now: NOW, isStopping: () => (reads = hits.length) > 0 });

        expect(first.checked).toBeLessThan(6);

        const second = await fillDueBlurbs(testDb.db, { now: NOW });

        expect(first.checked + second.checked).toBe(6);
        expect(reads).toBeGreaterThan(0);
    });

    test("an item the database refuses doesn't stop the rest; the pass rejects once at the end", async () => {
        const feedId = await feedOf();
        // Newest first, so the refused one is read before the last.
        const ids = await Promise.all(['Refused', 'Refused', 'Refused', 'Fine'].map((title, i) =>
            itemOf(feedId, `/r${i}`, { title, firstSeenAt: new Date(NOW.getTime() - i * 1000) })));

        ids.forEach((_, i) => servePage(`/r${i}`, og(`Page ${i}.`)));
        await testDb.db.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
        await testDb.db.execute(sql`create trigger refuse before update of summary on items for each row when (new.title = 'Refused') execute function refuse()`);

        try {
            await expect(fillDueBlurbs(testDb.db, { now: NOW })).rejects.toThrow();
            expect((await itemRow(ids[3]!)).summary).toBe('Page 3.');
        } finally {
            await testDb.db.execute(sql`drop function refuse cascade`);
        }
    });

    test('claims nothing when the pass starts after its deadline', async () => {
        await itemOf(await feedOf(), '/a');

        expect(await fillDueBlurbs(testDb.db, { now: NOW, deadline: Date.now() - 1 })).toEqual({ checked: 0, filled: 0 });
        expect(hits).toEqual([]);
    });
});

describe('a summary that arrives meanwhile', () => {
    test("the feed's own summary written during the read is kept", async () => {
        const id = await itemOf(await feedOf(), '/a');

        routes.set('/a', (_req, res) => {
            // The feed's refresh lands while the page is being read.
            void testDb.db
                .update(items)
                .set({ summary: "The feed's own." })
                .where(eq(items.id, id))
                .then(() => res.type('html').send(`<html><head>${og('From the page.')}</head></html>`));
        });

        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 1, filled: 0 });
        expect((await itemRow(id)).summary).toBe("The feed's own.");
    });

    test('an article that got another link during the read keeps no summary of its old page, and its new one is read', async () => {
        const id = await itemOf(await feedOf(), '/old');

        servePage('/new', og('About the new page.'));
        routes.set('/old', async (_req, res) => {
            // What the feed's refresh does with a new link.
            await testDb.db.update(items).set({ url: `${server.url}/new`, pageCheckedAt: null }).where(eq(items.id, id));
            res.type('html').send(`<html><head>${og('About the old page.')}</head></html>`);
        });

        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 1, filled: 0 });
        expect((await itemRow(id)).summary).toBe('');
        expect(await fillDueBlurbs(testDb.db, { now: NOW })).toEqual({ checked: 1, filled: 1 });
        expect((await itemRow(id)).summary).toBe('About the new page.');
    });
});

test('the feeds table is untouched (health is not the pass’s business)', async () => {
    const feedId = await feedOf();

    await itemOf(feedId, '/a');

    const [before] = await testDb.db.select().from(feeds).where(eq(feeds.id, feedId));

    await fillDueBlurbs(testDb.db, { now: NOW });

    const [after] = await testDb.db.select().from(feeds).where(eq(feeds.id, feedId));

    expect(after).toEqual(before);
});

describe("the page's first paragraph, when its description is no summary", () => {
    const TAGLINE = 'We are on a journey to advance open source.';
    const lead = (n: number) => `Lead ${n}: this paragraph says what the article is about, at enough length to be its summary.`;
    const body = (n: number) => `<main><p>By Jane</p><p>${lead(n)}</p></main>`;
    const day = (n: number) => ({ firstSeenAt: new Date(NOW.getTime() - n * DAY_MS) });
    const taglineOf = async (feedId: string) => {
        const [feed] = await testDb.db.select({ pageTagline: feeds.pageTagline }).from(feeds).where(eq(feeds.id, feedId));

        return feed?.pageTagline;
    };

    test('is used when the description only names the author and the site', async () => {
        const id = await itemOf(await feedOf(), '/a');

        servePage('/a', og('A Blog post by IBM Granite on Hugging Face'), body(1));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe(lead(1));
    });

    test("is used when the description is the feed's known tagline", async () => {
        const feedId = await feedOf();
        const id = await itemOf(feedId, '/a');

        await testDb.db.update(feeds).set({ pageTagline: TAGLINE }).where(eq(feeds.id, feedId));
        servePage('/a', og(TAGLINE), body(1));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe(lead(1));
    });

    test('is not used when the description is a summary', async () => {
        const id = await itemOf(await feedOf(), '/a');

        servePage('/a', og('What the article is about.'), body(1));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).summary).toBe('What the article is about.');
    });

    test('reaches an item cleared for holding the tagline, on a later pass', async () => {
        const feedId = await feedOf();
        const older = await itemOf(feedId, '/t1', day(2));
        const newer = await itemOf(feedId, '/t2', day(1));

        servePage('/t1', og(TAGLINE), body(1));
        servePage('/t2', og(TAGLINE), body(2));

        // Newest first: t2 stores the description; t1 finds its copy, so t2 is cleared and due again, and t1 takes its
        // paragraph; t2 is read again and takes its own; then nothing is due.
        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 1, filled: 1 });
        expect((await itemRow(newer)).summary).toBe(TAGLINE);
        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 1, filled: 1 });
        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 1, filled: 1 });
        expect(await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 })).toEqual({ checked: 0, filled: 0 });

        expect((await itemRow(older)).summary).toBe(lead(1));
        expect((await itemRow(newer)).summary).toBe(lead(2));
        expect(await taglineOf(feedId)).toBe(TAGLINE);
    });

    test('clears an item that stored the tagline before it was known, without reading it again', async () => {
        const feedId = await feedOf();
        const raced = await itemOf(feedId, '/r', { ...day(2), summary: TAGLINE, pageCheckedAt: NOW });
        const id = await itemOf(feedId, '/a', day(1));

        await testDb.db.update(feeds).set({ pageTagline: TAGLINE }).where(eq(feeds.id, feedId));
        servePage('/a', og(TAGLINE), body(1));
        await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 });

        expect(await itemRow(raced)).toMatchObject({ summary: '', pageCheckedAt: NOW });
        expect((await itemRow(id)).summary).toBe(lead(1));
    });

    test('is stored once, then taken off both items and remembered when a second one gets the same paragraph', async () => {
        const feedId = await feedOf();
        const older = await itemOf(feedId, '/s1', day(2));
        const newer = await itemOf(feedId, '/s2', day(1));

        servePage('/s1', '', body(7));
        servePage('/s2', '', body(7));

        await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 });
        expect((await itemRow(newer)).summary).toBe(lead(7));

        await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 });
        expect((await itemRow(older)).summary).toBe('');
        expect((await itemRow(newer)).summary).toBe('');
        expect(await taglineOf(feedId)).toBe(lead(7));
    });

    test('is never stored by a third item once two got it', async () => {
        const feedId = await feedOf();
        const ids = [await itemOf(feedId, '/s1', day(3)), await itemOf(feedId, '/s2', day(2)), await itemOf(feedId, '/s3', day(1))];

        for (const path of ['/s1', '/s2', '/s3'])
            servePage(path, '', body(7));

        for (let pass = 0; pass < 4; pass++)
            await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 });

        for (const id of ids)
            expect((await itemRow(id)).summary).toBe('');
    });

    test('is not used when it is the description the page gave, already found to be the tagline: no item is read forever', async () => {
        const feedId = await feedOf();
        const both = 'This site is a place where every page opens with the same paragraph as its description, long enough.';
        const older = await itemOf(feedId, '/h1', day(2));
        const newer = await itemOf(feedId, '/h2', day(1));

        for (const path of ['/h1', '/h2'])
            servePage(path, og(both), `<main><p>${both}</p></main>`);

        for (let pass = 0; pass < 8; pass++)
            await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 });

        // Each read once, and the first one again after it lost the tagline.
        expect(hits).toHaveLength(3);
        expect((await itemRow(older)).summary).toBe('');
        expect((await itemRow(newer)).summary).toBe('');
    });

    test("remembers each of a site's taglines, so a re-read item doesn't store the other one", async () => {
        const feedId = await feedOf();
        const first = 'The first tagline this site gives on some of its pages.';
        const second = 'The second tagline this site gives on its other pages.';

        for (const [path, tagline, days] of [
            ['/a1', first, 4],
            ['/a2', first, 3],
            ['/b1', second, 2],
            ['/b2', second, 1],
        ] as const) {
            await itemOf(feedId, path, day(days));
            servePage(path, og(tagline));
        }

        for (let pass = 0; pass < 8; pass++)
            await fillDueBlurbs(testDb.db, { now: NOW, limit: 1 });

        const summaries = await testDb.db.select({ summary: items.summary }).from(items).where(eq(items.feedId, feedId));

        expect(summaries.map((row) => row.summary)).toEqual(['', '', '', '']);
        expect((await taglineOf(feedId))?.split('\n').sort()).toEqual([first, second].sort());
    });
});

describe('filling image alt text', () => {
    // A whole article whose one image the feed left without alt.
    const imageItem = (feedId: string, path: string, summary: string, values: Partial<typeof items.$inferInsert> = {}) =>
        itemOf(feedId, path, {
            summary,
            hasFullContent: true,
            hasUndescribedImages: true,
            contentHtml: '<p>Text.</p><img src="https://cdn.test/chart.png">',
            ...values,
        });

    test("an item with its own summary gets its page's alt text, and keeps its summary", async () => {
        const id = await imageItem(await feedOf(), '/a', 'From the feed');

        servePage('/a', og('From the page'), '<img src="/up/chart-1024x683.png" alt="Sales by year">');
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect(await itemRow(id)).toMatchObject({ imageAlts: { chart: 'Sales by year' }, summary: 'From the feed' });
    });

    test('one page read fills both the summary and the alt text', async () => {
        const id = await imageItem(await feedOf(), '/a', '');

        servePage('/a', og('From the page'), '<img src="/up/chart.png" alt="Sales by year">');
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect(await itemRow(id)).toMatchObject({ imageAlts: { chart: 'Sales by year' }, summary: 'From the page' });
        expect(hits).toHaveLength(1);
    });

    test('an item with a summary and no undescribed images is not claimed', async () => {
        const id = await itemOf(await feedOf(), '/a', { summary: 'From the feed', hasFullContent: true });

        servePage('/a', og('From the page'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect(hits).toEqual([]);
        expect((await itemRow(id)).pageCheckedAt).toBeNull();
    });

    test('a page that describes nothing leaves the alt text empty but the item checked', async () => {
        const id = await imageItem(await feedOf(), '/a', 'From the feed');

        servePage('/a', og('From the page'), '<img src="/up/other.png" alt="Something else">');
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect(await itemRow(id)).toMatchObject({ imageAlts: null, pageCheckedAt: NOW });
    });

    test("an item claimed only for its images never touches the feed's tagline memory", async () => {
        const feedId = await feedOf();

        await imageItem(feedId, '/a', 'First summary');
        await imageItem(feedId, '/b', 'Second summary');
        servePage('/a', og('The site tagline'));
        servePage('/b', og('The site tagline'));
        await fillDueBlurbs(testDb.db, { now: NOW });

        const [feed] = await testDb.db.select({ pageTagline: feeds.pageTagline }).from(feeds).where(eq(feeds.id, feedId));

        expect([...hits].sort()).toEqual(['/a', '/b']);
        expect(feed!.pageTagline).toBeNull();
    });

    test("an image-only item whose page repeats a sibling's page summary leaves the memory alone", async () => {
        const feedId = await feedOf();
        const sibling = await itemOf(feedId, '/c', { summary: 'The site tagline', pageCheckedAt: new Date(NOW.getTime() - 60_000) });

        await imageItem(feedId, '/b', 'From the feed');
        servePage('/b', og('The site tagline'), '<img src="/chart.png" alt="Sales">');
        await fillDueBlurbs(testDb.db, { now: NOW });

        const [feed] = await testDb.db.select({ pageTagline: feeds.pageTagline }).from(feeds).where(eq(feeds.id, feedId));

        expect(feed!.pageTagline).toBeNull();
        expect((await itemRow(sibling)).summary).toBe('The site tagline');
    });

    // A new feed's whole back catalogue is first seen at once; only recent articles are worth a page read each.
    test('an image item published before the window is not claimed, though first seen now', async () => {
        const id = await imageItem(await feedOf(), '/a', 'From the feed', { publishedAt: new Date(NOW.getTime() - 30 * DAY_MS) });

        servePage('/a', og('From the page'), '<img src="/chart.png" alt="Sales">');
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect(hits).toEqual([]);
        expect((await itemRow(id)).pageCheckedAt).toBeNull();
    });

    test("a link changed while the page is read keeps none of the old page's alt text", async () => {
        const id = await imageItem(await feedOf(), '/old', 'From the feed');

        routes.set('/old', async (_req, res) => {
            // What ingest does for a new link meanwhile: the new link, its alt text and page stamp cleared.
            await testDb.db
                .update(items)
                .set({ url: `${server.url}/new`, imageAlts: null, pageCheckedAt: null })
                .where(eq(items.id, id));
            res.type('html').send('<html><body><img src="/chart.png" alt="Old page picture"></body></html>');
        });
        await fillDueBlurbs(testDb.db, { now: NOW });

        expect((await itemRow(id)).imageAlts).toBeNull();
    });
});
