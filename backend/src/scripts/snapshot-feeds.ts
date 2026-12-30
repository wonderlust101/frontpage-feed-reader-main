// Downloads the guest catalogue's feeds (packages/shared) into test/fixtures/feeds/curated/
// so tests run offline. Large feeds are trimmed to their first 10 items.
// With --set quality: the feeds in test/fixtures/feeds/quality/feeds.json (the quality snapshot's problem feeds),
// trimmed harder (5 items over 80 KB).
// Usage: bun run fixtures:feeds, bun run fixtures:quality

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env';
import { errorMessage } from '../lib/error-code';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { fetchFeed, limitItems } from '../lib/feed';

export interface CuratedFixture { slug: string; title: string; feedUrl: string; file: string; contentType: string | null }

const QUALITY = process.argv.includes('--set') && process.argv[process.argv.indexOf('--set') + 1] === 'quality';
const OUT_DIR = join(import.meta.dir, `../../test/fixtures/feeds/${QUALITY ? 'quality' : 'curated'}`);
const MAX_BYTES = 80 * 1024;
const FIXTURE_MAX_ITEMS = QUALITY ? 5 : 10;
const FETCH_TIMEOUT_MS = 20_000;

const feeds: Array<{ title: string; feedUrl: string }> = QUALITY
    ? JSON.parse(await readFile(join(OUT_DIR, 'feeds.json'), 'utf8'))
    : CATALOGUE.flatMap((category) => category.feeds);

await mkdir(OUT_DIR, { recursive: true });

const previous: CuratedFixture[] = JSON.parse(await readFile(join(OUT_DIR, 'manifest.json'), 'utf8').catch(() => '[]'));
const manifest: CuratedFixture[] = [];

for (const feed of feeds) {
    const slug = slugify(feed.title);
    const file = `${slug}.xml`;

    try {
        const result = await fetchFeed(feed.feedUrl, { timeoutMs: FETCH_TIMEOUT_MS, userAgent: env.FEED_USER_AGENT });

        if (result.notModified)
            throw new Error('unexpected 304');

        let bytes = result.bytes;

        if (bytes.byteLength > MAX_BYTES) {
            // Node's latin1 maps bytes 1:1 (TextDecoder's "latin1" doesn't), so trimming can't corrupt characters.
            const latin1 = Buffer.from(bytes).toString('latin1');

            bytes = new Uint8Array(Buffer.from(limitItems(latin1, FIXTURE_MAX_ITEMS).xml, 'latin1'));
        }

        await writeFile(join(OUT_DIR, file), bytes);
        manifest.push({ slug, title: feed.title, feedUrl: result.finalUrl, file, contentType: result.contentType });
        console.log(`✓ ${feed.title} (${bytes.byteLength} bytes)`);
    } catch (err) {
        // Its last snapshot is still on disk, so it stays listed: the two must match (structure.test.ts).
        const kept = previous.find((fixture) => fixture.slug === slug);

        if (kept)
            manifest.push(kept);

        console.error(`✗ ${feed.title}: ${errorMessage(err)}${kept ? ' (kept the last snapshot)' : ''}`);
    }
}

await writeFile(join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 4)}\n`);
console.log(`\nListed ${manifest.length}/${feeds.length} feeds in ${OUT_DIR}`);

/**
 * A file-safe name for a feed's snapshot.
 *
 * @param title - The feed's title.
 * @returns It lowercased, with runs of other characters turned into "-": "Simon Willison's Weblog" →
 * "simon-willison-s-weblog".
 */
function slugify(title: string): string {
    return title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}
