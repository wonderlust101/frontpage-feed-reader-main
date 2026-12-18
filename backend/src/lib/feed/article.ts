import { Defuddle } from 'defuddle/node';
import { parseHTML } from 'linkedom';
import { FEED_HTML_RULES, htmlToText, sanitizeFeedHtml } from './sanitize';

// Below this much text a page gave no article ("Enable JavaScript", a cookie wall, a live blog's shell).
const ARTICLE_TEXT_MIN = 200;

// The page's article must be this much longer than the feed's preview, or it's the preview again (or a paywall teaser).
const LONGER_THAN_PREVIEW = 1.2;

// A page left bigger than this once scripts and styles go isn't parsed: its DOM would take hundreds of MB. Real
// articles' pages are ~90 KB in the middle case and 210 KB for 1 in 10; the Guardian's run past 1 MB.
export const PARSE_MAX_CHARS = 1.5 * 1024 * 1024;

// Blocks that are most of a page's weight and none of its article.
const NON_CONTENT_OPEN = /<(script|style|svg|noscript|template)\b/g;

// Where lazy-loading pages keep an image's real address until a script swaps it in.
const LAZY_IMAGE_ATTRIBUTES = [
    ['data-src', 'src'],
    ['data-lazy-src', 'src'],
    ['data-original', 'src'],
    ['data-srcset', 'srcset'],
    ['data-lazy-srcset', 'srcset'],
] as const;

/**
 * Pulls the article out of a web page and makes it safe to show, the same way as feed content.
 *
 * @remarks Before extraction, lazy images get their real address and frames from hosts we don't embed are dropped (ad
 * and tracking frames would otherwise become link cards). defuddle's own fetching (third-party APIs for some sites) is
 * off: every request must go through `fetchFeed`'s address checks.
 * @param pageHtml - The page's HTML.
 * @param pageUrl - Where the page was read from, after redirects; relative links resolve against it.
 * @param previewText - The feed's preview as text: the article must be longer.
 * @returns The article's safe HTML, or null when the page gave none or is too big to parse.
 */
export async function extractArticle(pageHtml: string, pageUrl: string, previewText: string): Promise<string | null> {
    const html = withoutNonContent(pageHtml);

    if (html.length > PARSE_MAX_CHARS)
        return null;

    const { document } = parseHTML(html);

    // Not a page at all (a PDF served as HTML): defuddle would only log an error.
    if (!document.documentElement)
        return null;

    for (const image of document.querySelectorAll('img, source')) {
        for (const [from, to] of LAZY_IMAGE_ATTRIBUTES) {
            const value = image.getAttribute(from);
            const current = image.getAttribute(to);

            // A placeholder (`data:` image) or nothing at all gives way to the real address.
            if (value && (!current || current.startsWith('data:')))
                image.setAttribute(to, value);
        }
    }

    for (const frame of document.querySelectorAll('iframe')) {
        const host = URL.parse(frame.getAttribute('src') ?? '', pageUrl)?.hostname;

        if (!host || !FEED_HTML_RULES.embedHosts.includes(host))
            frame.remove();
    }

    // On a discussion page (Hacker News, Reddit, GitHub issues…) the article is the post: replies are someone else's text.
    const { content } = await Defuddle(document as unknown as Parameters<typeof Defuddle>[0], pageUrl, { useAsync: false, includeReplies: false });
    const article = sanitizeFeedHtml(content, pageUrl);
    const textLength = htmlToText(article).length;

    return textLength >= ARTICLE_TEXT_MIN && textLength > previewText.length * LONGER_THAN_PREVIEW ? article : null;
}

/**
 * {@link extractArticle} in a worker thread that is terminated after `timeoutMs`, so a page that parses slowly never
 * blocks the server.
 *
 * @remarks A new worker each time (~100 ms to start): a terminated one can't be reused, and pages are read one open at a
 * time, not in bulk.
 * @param html - The page's HTML.
 * @param pageUrl - Where the page was read from, after redirects.
 * @param previewText - The feed's preview as text.
 * @param timeoutMs - How long the parse may take.
 * @returns The article's safe HTML, or null when the page gave none, failed or took too long.
 */
export function extractArticleInWorker(html: string, pageUrl: string, previewText: string, timeoutMs: number): Promise<string | null> {
    const worker = new Worker(new URL('./article.worker.ts', import.meta.url));

    return new Promise((resolve) => {
        const finish = (article: string | null) => {
            clearTimeout(timer);
            void worker.terminate();
            resolve(article);
        };
        const timer = setTimeout(() => finish(null), timeoutMs);

        worker.onmessage = (event: MessageEvent<string | null>) => finish(event.data);
        worker.onerror = () => finish(null);
        worker.postMessage({ html, pageUrl, previewText });
    });
}

/**
 * The page without its scripts, styles, drawings and templates, in one pass (no regex backtracking on a hostile page).
 *
 * @param html - The page's HTML.
 * @returns The HTML with those blocks cut out; an unclosed one runs to the end, so it's cut to the end.
 */
function withoutNonContent(html: string): string {
    const lower = html.toLowerCase();
    let kept = '';
    let from = 0;

    for (const open of lower.matchAll(NON_CONTENT_OPEN)) {
        // Inside a block already cut (an <svg> in a <noscript>).
        if (open.index < from)
            continue;

        kept += html.slice(from, open.index);

        const close = lower.indexOf(`</${open[1]}`, open.index);

        if (close < 0)
            return kept;

        from = lower.indexOf('>', close) + 1 || html.length;
    }

    return kept + html.slice(from);
}
