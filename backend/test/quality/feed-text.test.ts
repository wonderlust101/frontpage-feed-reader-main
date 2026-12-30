// What readers see from real feeds: each item's date, summary and preview flag, and the start and end of its article body
// as the reader gets it, with its length and pictures so a change in the middle shows too. A change to feed cleanup shows
// up here as a snapshot diff, so read the diff before updating it (bun test test/quality/ --update-snapshots).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findRepeatedBlocks } from '../../src/lib/feed/article-cleanup';
import { decodeFeed } from '../../src/lib/feed/decode';
import { normalizeFeed } from '../../src/lib/feed/normalize';
import { htmlToText } from '../../src/lib/feed/text';
import { prepareArticleHtml } from '../../src/modules/images/images.links';
import type { CuratedFixture } from '../../src/scripts/snapshot-feeds';
import { FIXTURES_DIR, readFixture } from '../helpers/fixtures';

// After the feeds were saved: a later date counts as impossible, and is dropped.
const NOW = Date.parse('2026-12-20T00:00:00Z');
const EDGE = 300;

const sets = ['curated', 'quality'].flatMap((set) =>
    (JSON.parse(readFileSync(join(FIXTURES_DIR, set, 'manifest.json'), 'utf8')) as CuratedFixture[]).map((fixture) => ({ set, ...fixture })),
);

describe('what readers see', () => {
    test.each(sets.map((fixture) => [`${fixture.set}/${fixture.slug}`, fixture] as const))('%s', (_name, fixture) => {
        const feed = normalizeFeed(decodeFeed(readFixture(`${fixture.set}/${fixture.file}`), fixture.contentType ?? undefined), { url: fixture.feedUrl, now: NOW });
        const repeatedBlocks = new Set(findRepeatedBlocks(feed.items.map((item) => item.contentHtml)));
        const records = feed.items.map((item) => {
            const { html } = prepareArticleHtml(item.contentHtml, { articleUrl: item.url, author: item.author, repeatedBlocks });
            const body = htmlToText(html);

            return {
                title: item.title,
                publishedAt: item.publishedAt,
                summary: item.summary,
                hasFullContent: item.hasFullContent,
                bodyStart: body.slice(0, EDGE),
                bodyEnd: body.length > EDGE ? body.slice(-EDGE) : '',
                bodyLength: body.length,
                images: html.match(/<img\b/g)?.length ?? 0,
            };
        });

        expect(records).toMatchSnapshot();
    });
});
