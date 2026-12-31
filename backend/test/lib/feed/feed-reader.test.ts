import { describe, expect, jest, test } from 'bun:test';
import { WebPageError } from '../../../src/errors';
import { findRepeatedBlocks } from '../../../src/lib/feed/article-cleanup';
import { readFeed, type FeedDownload } from '../../../src/lib/feed/feed-reader';
import { normalizeFeed } from '../../../src/lib/feed/normalize';
import { httpErrorFrom } from '../../helpers/errors';
import { readFixture } from '../../helpers/fixtures';

const URL_READ = 'https://site.example/feed.xml';
const NOW = Date.parse('2026-01-01T00:00:00Z');

// A download with this text as its body.
function download(text: string, options: Partial<FeedDownload> = {}): FeedDownload {
    return { bytes: new TextEncoder().encode(text), contentType: 'application/rss+xml', url: URL_READ, now: NOW, ...options };
}

const LONG_ITEM = `<item><title>t</title><description><![CDATA[${'<p>Some words of a story.</p>'.repeat(300)}]]></description></item>`;
// Takes a second or more to read.
const LONG_FEED = `<rss version="2.0"><channel><title>t</title>${LONG_ITEM.repeat(480)}</channel></rss>`;

describe('readFeed', () => {
    test('gives what normalizeFeed gives, by the clock and the charset it is told', async () => {
        const xml = new TextDecoder().decode(readFixture('curated/css-tricks.xml'));
        const feed = await readFeed(download(xml, { requestedUrl: 'https://asked.example/' }));

        expect(feed.items.length).toBeGreaterThan(5);
        expect(feed).toMatchObject(normalizeFeed(xml, { url: URL_READ, requestedUrl: 'https://asked.example/', now: NOW }));

        const latin = await readFeed(download('', { bytes: readFixture('odd/iso-8859-1-header-only.xml'), contentType: 'application/rss+xml; charset=ISO-8859-1' }));

        expect(latin.items[0]?.title).toBe('Grüße aus München');
    });

    test('says what storing the feed needs: the blocks its articles share, and which have pictures without a description', async () => {
        const block = '<p>Support our newsroom: subscribe today for more stories like this one.</p>';
        const item = (index: number, picture: string) => `<item><title>${index}</title><guid>${index}</guid><description><![CDATA[<p>Story number ${index} has words of its own.</p>${picture}${block}]]></description></item>`;
        const items = [1, 2, 3, 4, 5].map((index) => item(index, index === 2 ? '<img src="https://e.x/chart.png">' : '<img src="https://e.x/a.png" alt="A">'));
        const feed = await readFeed(download(`<rss version="2.0"><channel><title>t</title>${items.join('')}</channel></rss>`));

        expect(feed.repeatedBlocks).toEqual(findRepeatedBlocks(feed.items.map(({ contentHtml }) => contentHtml)));
        expect(feed.repeatedBlocks).toHaveLength(1);
        expect(feed.items.map(({ title, hasUndescribedImages }) => [title, hasUndescribedImages])).toEqual([['1', false], ['2', true], ['3', false], ['4', false], ['5', false]]);
    });

    test('a web page is refused with the feed it links to', async () => {
        const err = await httpErrorFrom(readFeed(download('<!doctype html><html><head><link rel="alternate" type="application/rss+xml" href="/rss"></head></html>')));

        expect(err).toBeInstanceOf(WebPageError);
        expect(err).toMatchObject({ status: 422, code: 'not_a_feed', pageUrl: URL_READ, feedLink: 'https://site.example/rss', bodyLinks: [] });
        expect(await httpErrorFrom(readFeed(download('<!doctype html><html><body><a href="/feed.xml">RSS</a></body></html>')))).toMatchObject({
            feedLink: null,
            bodyLinks: ['https://site.example/feed.xml'],
        });
    });

    test('a feed nobody can read keeps its own error', async () => {
        expect(await httpErrorFrom(readFeed(download('')))).toMatchObject({ status: 422, code: 'not_a_feed', message: 'The response was empty', retryable: false });
    });

    test('a feed that takes too long is refused for good, like any that can\'t be read', async () => {
        jest.useFakeTimers();

        try {
            const reading = httpErrorFrom(readFeed(download(LONG_FEED)));

            // Its turn has come, and its time runs.
            await Promise.resolve();
            jest.advanceTimersByTime(10_000);

            expect(await reading).toMatchObject({ status: 422, code: 'parse_error', retryable: false });
        } finally {
            jest.useRealTimers();
        }
    });

    test('this process goes on answering while a feed takes its time', async () => {
        let longestWait = 0;
        let last = performance.now();
        const clock = setInterval(() => {
            longestWait = Math.max(longestWait, performance.now() - last);
            last = performance.now();
        }, 5);
        const started = performance.now();
        const feed = await readFeed(download(LONG_FEED));

        clearInterval(clock);
        expect(feed.items.length).toBeGreaterThan(0);
        expect(performance.now() - started).toBeGreaterThan(longestWait * 3);
    });
});
