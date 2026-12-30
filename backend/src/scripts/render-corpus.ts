// Renders every item of the frozen corpus (capture-corpus.ts) the way the reader shows it: summary, preview flag and
// article, using the same functions as ingest, the page-summary pass and getItem. Two renders are compared with
// diff-renders.ts.
// Usage: bun run corpus:render <name>   → .feed-corpus/renders/<name>.json

import { createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env';
import { decodeFeed, findRepeatedBlocks, normalizeFeed } from '../lib/feed';
import { htmlToText } from '../lib/feed/text';
import { pageBlurb, pageLead } from '../lib/feed/page-summary';
import { BLURBS_PER_FEED } from '../modules/feeds/feeds.blurbs';
import { prepareArticleHtml } from '../modules/images/images.links';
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
    const descriptions = new Map<string, string>();
    const leads = new Map<string, string>();

    // The page-summary pass: a fresh subscription's items are all first seen now, so every item without a summary is due.
    for (const item of shown) {
        if (item.summary || !item.url)
            continue;

        const page = pages.get(item.url);

        if (!page)
            throw new Error(`${feed.title}: no page entry for ${item.url}; capture the corpus again.`);

        if (!page.file)
            continue;

        const pageHtml = decodeFeed(new Uint8Array(await readFile(join(CORPUS_DIR, 'pages', page.file))), page.contentType ?? undefined);
        const description = pageBlurb(pageHtml, item.title);
        const lead = pageLead(pageHtml, item.title);

        if (description)
            descriptions.set(item.id, description);

        if (lead)
            leads.set(item.id, lead);
    }

    // Mirrors isSiteText in feeds.blurbs.ts (it needs the database), as its final state: a description two items got is
    // site-wide, and those items fall back to their first paragraph, unless it is that same or a site-wide text; then any
    // text two items would show is no one's.
    const count = (texts: Iterable<string>): Map<string, number> => {
        const counts = new Map<string, number>();

        for (const text of texts)
            counts.set(text, (counts.get(text) ?? 0) + 1);

        return counts;
    };
    const descriptionCounts = count(descriptions.values());
    const isSiteWide = (text: string): boolean => (descriptionCounts.get(text) ?? 0) >= 2;
    const candidates = new Map<string, string>();

    for (const item of shown) {
        const description = descriptions.get(item.id);
        const lead = leads.get(item.id);

        if (description !== undefined && !isSiteWide(description))
            candidates.set(item.id, description);
        else if (lead !== undefined && lead !== description && !isSiteWide(lead))
            candidates.set(item.id, lead);
    }

    const candidateCounts = count(candidates.values());

    return shown.map((item) => {
        const candidate = candidates.get(item.id);
        const fromPage = candidate !== undefined && (candidateCounts.get(candidate) ?? 0) < 2 ? candidate : '';
        const summary = item.summary || fromPage;
        const { html } = prepareArticleHtml(item.contentHtml, { articleUrl: item.url, repeatedBlocks, author: item.author });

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
