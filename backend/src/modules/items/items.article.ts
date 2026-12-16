import { env } from '../../config/env';
import { HttpError, ServiceUnavailableError } from '../../errors';
import { decodeFeed, extractArticleInWorker, fetchFeed, htmlToText } from '../../lib/feed';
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

// Opening an article waits at most about 4 s for its page, under the frontend's 5 s server-side read: the download (its
// queue and host wait included) gets 2.5 s, then the parse a 0.3 s queue and 1.2 s in a worker thread.
export const DOWNLOAD_TIME_LIMIT_MS = 2_500;
export const PARSE_TIME_LIMIT_MS = 1_200;
const HOST_WAIT_MS = 1_000;
const PAGE_MAX_BYTES = 2 * 1024 * 1024;
const ARTICLE_TTL_MS = 6 * 60 * 60 * 1000;
// A page that failed isn't tried again for a while, so every open of a blocked site doesn't wait; a slow or down site
// (a timeout, a 5xx) only for a minute, so a short outage doesn't hide its articles for half an hour.
const FAILURE_TTL_MS = 30 * 60 * 1000;
const TRANSIENT_FAILURE_TTL_MS = 60 * 1000;
// About 20 MB of memory (two bytes a character).
const CACHE_MAX_CHARS = 10_000_000;

// A download holds up to 2 MB until it's parsed: at most 4 at once across every host.
const downloads = createWorkLimiter({ maxActive: 4, maxWaiting: 8, maxWaitMs: 500 });
// Each parse is a worker thread with its own DOM (hundreds of MB for a 1.5 MB page): one at a time.
const parses = createWorkLimiter({ maxActive: 1, maxWaiting: 4, maxWaitMs: 300 });

const BUSY = Symbol('busy');
const TRANSIENT = Symbol('transient');

/**
 * A reader of items' pages with its own cache: articles kept 6 hours, failures 30 minutes (a slow or down site 1
 * minute), the least recently read dropped past the size cap. Two reads of one item at once share a fetch.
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
        cachedChars += size(key, html);

        for (const [oldKey, entry] of cache) {
            if (cachedChars <= cacheMaxChars)
                break;

            cache.delete(oldKey);
            cachedChars -= size(oldKey, entry.html);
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
            cachedChars -= size(key, cached.html);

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

                    const html = result === TRANSIENT ? null : result;
                    const ttl = result === TRANSIENT ? TRANSIENT_FAILURE_TTL_MS : html ? ARTICLE_TTL_MS : FAILURE_TTL_MS;

                    remember(key, html, now() + ttl);

                    return html;
                })
                .finally(() => inFlight.delete(key));
            inFlight.set(key, pending);
        }

        return pending;
    }

    return { read };
}

/**
 * What a cache entry costs the cap: its article and its key, so failures (no article) count too.
 *
 * @param key - The entry's key.
 * @param html - Its article, or null.
 * @returns Its size in characters.
 */
const size = (key: string, html: string | null) => key.length + (html?.length ?? 0);

/** The reader the API uses. */
export const pageArticles = createPageArticleReader();

/**
 * Downloads an item's page and pulls out its article in a worker thread, in about 4 s at most.
 *
 * @remarks Goes through `fetchFeed` (address checks on every hop, no cookies) and the per-host limit every feed fetch
 * shares. Any failure (refused, slow, not HTML, no article, a parse past its time) is null: the reader then gets the
 * feed's preview.
 * @param url - The item's page.
 * @param previewHtml - The feed's preview, which the article must be longer than.
 * @returns The article's HTML; null when there is none; TRANSIENT when the site was slow or down (worth trying again
 * soon); BUSY when a queue or the host had no room.
 */
async function fetchArticle(url: URL, previewHtml: string): Promise<string | null | typeof BUSY | typeof TRANSIENT> {
    const deadline = Date.now() + DOWNLOAD_TIME_LIMIT_MS;

    try {
        const page = await downloads.run(() => download(url, deadline));

        if (page === null || page === BUSY)
            return page;

        return await parses.run(() => extractArticleInWorker(page.html, page.finalUrl, htmlToText(previewHtml), PARSE_TIME_LIMIT_MS));
    } catch (err) {
        if (err instanceof ServiceUnavailableError)
            return BUSY;

        return err instanceof HttpError && err.retryable ? TRANSIENT : null;
    }
}

/**
 * An item's page as text, read by `deadline`.
 *
 * @param url - The page.
 * @param deadline - When the download must be done (ms since the epoch), the wait for the host included.
 * @returns The HTML and where it was read from after redirects; null when it isn't HTML; BUSY when the host had no room.
 * @throws {HttpError} What `fetchFeed` throws: refused, too large, too slow, unreachable.
 */
async function download(url: URL, deadline: number): Promise<{ html: string; finalUrl: string } | null | typeof BUSY> {
    const release = await hostLimiter.acquire(url.hostname, Math.min(HOST_WAIT_MS, deadline - Date.now()));

    if (!release)
        return BUSY;

    try {
        const page = await fetchFeed(url, {
            timeoutMs: Math.max(deadline - Date.now(), 1),
            maxBytes: PAGE_MAX_BYTES,
            userAgent: env.FEED_USER_AGENT,
            allowLoopback: env.FEED_ALLOW_LOOPBACK,
        });

        if (page.notModified || (page.contentType !== null && !page.contentType.toLowerCase().includes('html')))
            return null;

        return { html: decodeFeed(page.bytes, page.contentType), finalUrl: page.finalUrl };
    } finally {
        release();
    }
}
