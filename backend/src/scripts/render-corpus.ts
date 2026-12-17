// Renders every item of the frozen corpus (capture-corpus.ts) the way the reader shows it: summary, preview flag and
// article, using the same functions as ingest, the page-summary pass and getItem. Two renders are compared with
// diff-renders.ts.
// Usage: bun run corpus:render <name>   → .feed-corpus/renders/<name>.json

import { createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env';
import { decodeFeed, findRepeatedBlocks, normalizeFeed } from '../lib/feed';
import { htmlToText } from '../lib/feed/sanitize';
import { BLURBS_PER_FEED, pageBlurb } from '../modules/feeds/feeds.blurbs';
import { readerHtml } from '../modules/images/images.links';
import type { CorpusFeed, CorpusPage } from './capture-corpus';
import { CORPUS_DIR, type Render, type RenderedItem, renderPath } from './render-diff';

// The newest items of each feed that are rendered: the ones the corpus has pages for.
const ITEMS_PER_FEED = BLURBS_PER_FEED * 4;

if (import.meta.main)
    await renderCorpus(process.argv[2]);

/**
 * Renders the corpus and writes it under renders/.
 *
 * @param name - The render's name, such as "base" or a method's.
 */
async function renderCorpus(name: string | undefined): Promise<void> {
    if (!name)
        throw new Error('Usage: bun run corpus:render <name>');

    const feeds = JSON.parse(await readFile(join(CORPUS_DIR, 'manifest.json'), 'utf8')) as CorpusFeed[];
    const pages = new Map((JSON.parse(await readFile(join(CORPUS_DIR, 'pages.json'), 'utf8')) as CorpusPage[]).map((page) => [page.url, page]));
    const items: RenderedItem[] = [];

    for (const feed of feeds)
        items.push(...(await renderFeed(feed, pages)));

    const commit = Bun.spawnSync(['git', 'describe', '--always', '--dirty']).stdout.toString().trim();
    const render: Render = {
        header: {
            authUrl: env.AUTH_URL ?? '',
            secretHash: createHmac('sha256', env.AUTH_SECRET ?? '')
                .update('corpus-render')
                .digest('hex'),
            commit,
        },
        items,
    };

    await mkdir(join(CORPUS_DIR, 'renders'), { recursive: true });
    await writeFile(renderPath('renders', name), JSON.stringify(render));
    console.log(`Rendered ${items.length} items from ${feeds.length} feeds at ${commit} → renders/${name}.json`);
}

/**
 * One feed's newest items as the reader shows them.
 *
 * @param feed - The feed's corpus entry.
 * @param pages - The corpus's pages, by address.
 * @returns The rendered items.
 * @throws {Error} When an item needs a page the corpus never tried to fetch.
 */
async function renderFeed(feed: CorpusFeed, pages: ReadonlyMap<string, CorpusPage>): Promise<RenderedItem[]> {
    const bytes = new Uint8Array(await readFile(join(CORPUS_DIR, 'feeds', feed.file)));
    const normalized = normalizeFeed(decodeFeed(bytes, feed.contentType ?? undefined), { url: feed.feedUrl, now: Date.parse(feed.capturedAt) });
    const repeatedBlocks = new Set(findRepeatedBlocks(normalized.items.map((item) => item.contentHtml)));
    const shown = normalized.items.slice(0, ITEMS_PER_FEED);
    const blurbs = new Map<string, string>();

    // The page-summary pass: a fresh subscription's items are all first seen now, so every item without a summary is due.
    for (const item of shown) {
        if (item.summary || !item.url)
            continue;

        const page = pages.get(item.url);

        if (!page)
            throw new Error(`${feed.title}: no page entry for ${item.url}; capture the corpus again.`);

        const blurb = page.file
            ? pageBlurb(decodeFeed(new Uint8Array(await readFile(join(CORPUS_DIR, 'pages', page.file))), page.contentType ?? undefined), item.title)
            : null;

        if (blurb)
            blurbs.set(item.id, blurb);
    }

    // Mirrors isSiteTagline in feeds.blurbs.ts (it needs the database): a blurb two items got is the site's tagline.
    const counts = new Map<string, number>();

    for (const blurb of blurbs.values())
        counts.set(blurb, (counts.get(blurb) ?? 0) + 1);

    return shown.map((item) => {
        const pageSummary = blurbs.get(item.id);
        const fromPage = pageSummary !== undefined && (counts.get(pageSummary) ?? 0) < 2 ? pageSummary : '';
        const summary = item.summary || fromPage;
        const { html } = readerHtml(item.contentHtml, summary, { articleUrl: item.url, repeatedBlocks });

        return {
            feed: feed.title,
            id: item.id,
            title: item.title,
            url: item.url,
            summary,
            summarySource: item.summary ? 'feed' : fromPage ? 'page' : 'none',
            hasFullContent: item.hasFullContent,
            html,
            text: htmlToText(html),
        };
    });
}
