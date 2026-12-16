import { env } from '../../config/env';
import { ServiceUnavailableError } from '../../errors';
import { decodeFeed, extractArticle, fetchFeed, htmlToText } from '../../lib/feed';
import { createWorkLimiter } from '../../lib/images/work-limiter';
import { hostLimiter } from '../feeds/feeds.fetch';

/** What reading an item's page needs: its id (the cache key), its link and the feed's preview. */
export interface PageArticleSource {
    id: string;
    url: string | null;
    contentHtml: string;
}

export interface PageArticleReader {
    /**
     * The full article from an item's page, fetched when it isn't cached.
     *
     * @param item - The item.
     * @returns The article's safe HTML, or null when the page can't be read or gives no article.
     */
    read: (item: PageArticleSource) => Promise<string | null>;
}

export interface PageArticleReaderOptions {
    /** The cache's size cap, in characters of HTML. */
    cacheMaxChars?: number;
    /** The clock, for tests. */
    now?: () => number;
}

// Opening an article waits at most this long for its page (the frontend's server-side read gives up at 5 s).
export const PAGE_TIME_LIMIT_MS = 3_000;
const HOST_WAIT_MS = 1_000;
const PAGE_MAX_BYTES = 2 * 1024 * 1024;
const ARTICLE_TTL_MS = 6 * 60 * 60 * 1000;
// A page that failed isn't tried again for a while, so every open of a blocked site doesn't wait.
const FAILURE_TTL_MS = 30 * 60 * 1000;
// About 20 MB of memory (two bytes a character).
const CACHE_MAX_CHARS = 10_000_000;

// Parsing a page is the memory-heavy step: two at a time, and a short queue whose wait still fits the time limit.
const extractions = createWorkLimiter({ maxActive: 2, maxWaiting: 8, maxWaitMs: 500 });

const BUSY = Symbol('busy');

/**
 * A reader of items' pages with its own cache: articles kept 6 hours, failures 30 minutes, the least recently read
 * dropped past the size cap. Two reads of one item at once share a fetch.
 *
 * @remarks shortcut: the cache lives in this process, enough for the one Railway server; move it to a shared store if
 * the API runs on several. A busy host or a full extraction queue isn't cached: the next open tries again.
 * @param options - The cache cap and a clock.
 * @returns The reader.
 */
export function createPageArticleReader({ cacheMaxChars = CACHE_MAX_CHARS, now = Date.now }: PageArticleReaderOptions = {}): PageArticleReader {
    // A Map keeps insertion order, so its first entry is the least recently read.
    const cache = new Map<string, { html: string | null; expiresAt: number }>();
    const inFlight = new Map<string, Promise<string | null>>();
    let cachedChars = 0;

    /**
     * Adds an entry as the most recently read, then drops the least recently read past the cap.
     *
     * @param key - The item's id and link.
     * @param html - The article, or null for a page that gave none.
     * @param expiresAt - When the entry stops counting (ms since the epoch).
     */
    function remember(key: string, html: string | null, expiresAt: number): void {
        cache.set(key, { html, expiresAt });
        cachedChars += html?.length ?? 0;

        for (const [oldKey, entry] of cache) {
            if (cachedChars <= cacheMaxChars)
                break;

            cache.delete(oldKey);
            cachedChars -= entry.html?.length ?? 0;
        }
    }

    /**
     * The cached article while it's fresh, else the page's, read once however many ask at the same time.
     *
     * @param item - The item.
     * @returns The article's HTML, or null.
     */
    async function read(item: PageArticleSource): Promise<string | null> {
        const url = URL.parse(item.url ?? '');

        if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:'))
            return null;

        const key = `${item.id} ${url.href}`;
        const cached = cache.get(key);

        if (cached) {
            cache.delete(key);
            cachedChars -= cached.html?.length ?? 0;

            if (cached.expiresAt > now()) {
                remember(key, cached.html, cached.expiresAt);

                return cached.html;
            }
        }

        let pending = inFlight.get(key);

        if (!pending) {
            pending = fetchArticle(url, item.contentHtml)
                .then((result) => {
                    if (result === BUSY)
                        return null;

                    remember(key, result, now() + (result ? ARTICLE_TTL_MS : FAILURE_TTL_MS));

                    return result;
                })
                .finally(() => inFlight.delete(key));
            inFlight.set(key, pending);
        }

        return pending;
    }

    return { read };
}

/** The reader the API uses. */
export const pageArticles = createPageArticleReader();

/**
 * Downloads an item's page and pulls out its article, within {@link PAGE_TIME_LIMIT_MS}.
 *
 * @remarks Goes through `fetchFeed` (address checks on every hop, no cookies) and the per-host limit every feed fetch
 * shares. Any failure (refused, slow, not HTML, no article) is null: the reader then gets the feed's preview.
 * @param url - The item's page.
 * @param previewHtml - The feed's preview, which the article must be longer than.
 * @returns The article's HTML, null when there is none, or BUSY when the host or the extraction queue had no room.
 */
async function fetchArticle(url: URL, previewHtml: string): Promise<string | null | typeof BUSY> {
    const deadline = Date.now() + PAGE_TIME_LIMIT_MS;
    const release = await hostLimiter.acquire(url.hostname, HOST_WAIT_MS);

    if (!release)
        return BUSY;

    try {
        const page = await fetchFeed(url, {
            timeoutMs: Math.max(deadline - Date.now(), 1),
            maxBytes: PAGE_MAX_BYTES,
            userAgent: env.FEED_USER_AGENT,
            allowLoopback: env.FEED_ALLOW_LOOPBACK,
        });

        release();

        if (page.notModified || (page.contentType !== null && !page.contentType.toLowerCase().includes('html')))
            return null;

        const html = decodeFeed(page.bytes, page.contentType);

        return await extractions.run(() => extractArticle(html, page.finalUrl, htmlToText(previewHtml)));
    } catch (err) {
        return err instanceof ServiceUnavailableError ? BUSY : null;
    } finally {
        release();
    }
}
