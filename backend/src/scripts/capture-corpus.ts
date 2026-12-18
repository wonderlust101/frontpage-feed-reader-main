// Freezes the sample feeds, and the article pages behind their newest items, into .feed-corpus/ at the repo root, so
// two versions of the cleanup code can be compared item by item on the same input (render-corpus.ts, diff-renders.ts).
// The corpus is other people's content: it is git-ignored and never committed.
// Usage: bun run corpus:capture

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env';
import { errorMessage } from '../lib/error-code';
import { decodeFeed, fetchFeed, normalizeFeed } from '../lib/feed';
import { BLURBS_PER_FEED, PAGE_READ_BYTES } from '../modules/feeds/feeds.blurbs';
import frontpageFeeds from '../../../packages/shared/data/frontpage-sample-feeds.json';
import sampleFeeds from '../../data/sample-feeds.json';
import { CORPUS_DIR } from './render-diff';
import type { CuratedFixture } from './snapshot-feeds';

/** One frozen feed: where it came from, its file under feeds/, and when it was read (the render's "now"). */
export interface CorpusFeed extends CuratedFixture {
    capturedAt: string;
}

/** One article page the page-summary pass could read; `file` is null when it couldn't be fetched. */
export interface CorpusPage {
    url: string;
    file: string | null;
    status: 'ok' | `http-${number}` | 'error';
    contentType: string | null;
}

// A fresh subscription's items are all first seen now, so the page pass reads the page of every item without a summary.
// Pages are saved for every item a method could empty, up to the pass's per-feed share of four passes.
const PAGES_PER_FEED = BLURBS_PER_FEED * 4;
// Generous: a one-off capture can wait for a slow host that the live page pass (8 s) would give up on.
const FETCH_TIMEOUT_MS = 20_000;
// Fetches at a time; more trips sites' rate limits (429s).
const WORKERS = 6;

if (import.meta.main)
    await capture();

/**
 * Downloads every sample feed and its items' pages, and writes the two manifests.
 */
async function capture(): Promise<void> {
    await mkdir(join(CORPUS_DIR, 'feeds'), { recursive: true });
    await mkdir(join(CORPUS_DIR, 'pages'), { recursive: true });

    const seen = new Set<string>();
    const list = [...sampleFeeds.categories, ...frontpageFeeds.categories]
        .flatMap((category) => category.feeds)
        .filter((feed) => !seen.has(feed.feedUrl) && seen.add(feed.feedUrl));
    const slugs = new Set<string>();
    const feeds: CorpusFeed[] = [];
    const pageUrls: string[] = [];

    await inParallel(list, async (feed) => {
        try {
            const result = await fetchFeed(feed.feedUrl, { timeoutMs: FETCH_TIMEOUT_MS, userAgent: env.FEED_USER_AGENT });

            if (result.notModified)
                throw new Error('unexpected 304');

            const slug = uniqueSlug(feed.title, slugs);
            const capturedAt = new Date().toISOString();
            const normalized = normalizeFeed(decodeFeed(result.bytes, result.contentType ?? undefined), { url: result.finalUrl, now: Date.parse(capturedAt) });

            await writeFile(join(CORPUS_DIR, 'feeds', `${slug}.xml`), result.bytes);
            feeds.push({ slug, title: feed.title, feedUrl: result.finalUrl, file: `${slug}.xml`, contentType: result.contentType, capturedAt });
            pageUrls.push(...normalized.items.flatMap((item) => (item.url ? [item.url] : [])).slice(0, PAGES_PER_FEED));
            console.log(`✓ ${feed.title}`);
        } catch (err) {
            console.error(`✗ ${feed.title}: ${errorMessage(err)}`);
        }
    });

    const pages: CorpusPage[] = [];

    await inParallel([...new Set(pageUrls)], async (url) => {
        try {
            const result = await fetchFeed(url, { timeoutMs: FETCH_TIMEOUT_MS, readAtMost: PAGE_READ_BYTES, userAgent: env.FEED_USER_AGENT });

            if (result.notModified)
                throw new Error('unexpected 304');

            // Named by the address's sha1: any address makes a safe file name.
            const file = `${createHash('sha1').update(url).digest('hex')}.html`;

            await writeFile(join(CORPUS_DIR, 'pages', file), result.bytes);
            pages.push({ url, file, status: 'ok', contentType: result.contentType });
        } catch (err) {
            const status = /\b(\d{3})\b/.exec(errorMessage(err))?.[1];

            pages.push({ url, file: null, status: status ? `http-${Number(status)}` : 'error', contentType: null });
        }
    });

    feeds.sort((a, b) => a.slug.localeCompare(b.slug));
    pages.sort((a, b) => a.url.localeCompare(b.url));
    await writeFile(join(CORPUS_DIR, 'manifest.json'), `${JSON.stringify(feeds, null, 4)}\n`);
    await writeFile(join(CORPUS_DIR, 'pages.json'), `${JSON.stringify(pages, null, 4)}\n`);

    const byStatus: Record<string, number> = {};

    for (const page of pages)
        byStatus[page.status] = (byStatus[page.status] ?? 0) + 1;

    console.log(`\nSaved ${feeds.length}/${list.length} feeds and ${pages.length} pages:`, byStatus);
}

/**
 * Runs `work` over `inputs` with a few workers at a time.
 *
 * @param inputs - What to work on.
 * @param work - The work for one input; it handles its own errors.
 */
async function inParallel<T>(inputs: T[], work: (input: T) => Promise<void>): Promise<void> {
    const queue = [...inputs];

    await Promise.all(
        Array.from({ length: WORKERS }, async () => {
            for (let input = queue.shift(); input !== undefined; input = queue.shift())
                await work(input);
        }),
    );
}

/**
 * A file-safe name for a feed, unique within this capture ("bbc-news", then "bbc-news-2").
 *
 * @param title - The feed's title.
 * @param taken - Slugs already used; the new one is added.
 * @returns The slug.
 */
function uniqueSlug(title: string, taken: Set<string>): string {
    const base =
        title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'feed';
    let slug = base;

    for (let n = 2; taken.has(slug); n++)
        slug = `${base}-${n}`;

    taken.add(slug);

    return slug;
}
