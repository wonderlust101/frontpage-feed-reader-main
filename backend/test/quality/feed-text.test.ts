// What readers see from real feeds: each item's summary, preview flag and the start and end of its article body as
// the reader gets it. A change to feed cleanup shows up here as a snapshot diff, so read the diff before updating it
// (bun test test/quality/ --update-snapshots).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findRepeatedBlocks } from '../../src/lib/feed/article-cleanup';
import { decodeFeed } from '../../src/lib/feed/decode';
import { normalizeFeed } from '../../src/lib/feed/normalize';
import { htmlToText } from '../../src/lib/feed/sanitize';
import { prepareArticleHtml } from '../../src/modules/images/images.links';
import type { CuratedFixture } from '../../src/scripts/snapshot-feeds';
import { FIXTURES_DIR, readFixture } from '../helpers/fixtures';

const NOW = Date.parse('2026-12-16T00:00:00Z');
const EDGE = 300;

const sets = ['curated', 'quality'].flatMap((set) =>
    (JSON.parse(readFileSync(join(FIXTURES_DIR, set, 'manifest.json'), 'utf8')) as CuratedFixture[]).map((fixture) => ({ set, ...fixture })),
);

describe('what readers see', () => {
    test.each(sets.map((fixture) => [`${fixture.set}/${fixture.slug}`, fixture] as const))('%s', (_name, fixture) => {
        const feed = normalizeFeed(decodeFeed(readFixture(`${fixture.set}/${fixture.file}`), fixture.contentType ?? undefined), { url: fixture.feedUrl, now: NOW });
        const repeatedBlocks = new Set(findRepeatedBlocks(feed.items.map((item) => item.contentHtml)));
        const records = feed.items.map((item) => {
            const body = htmlToText(prepareArticleHtml(item.contentHtml, { articleUrl: item.url, repeatedBlocks }).html);

            return {
                title: item.title,
                summary: item.summary,
                hasFullContent: item.hasFullContent,
                bodyStart: body.slice(0, EDGE),
                bodyEnd: body.length > EDGE ? body.slice(-EDGE) : '',
            };
        });

        expect(records).toMatchSnapshot();
    });
});
