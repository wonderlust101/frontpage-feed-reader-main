import { Defuddle } from 'defuddle/node';
import { parseHTML } from 'linkedom';
import { FEED_HTML_RULES, htmlToText, sanitizeFeedHtml } from './sanitize';

// Below this much text a page gave no article ("Enable JavaScript", a cookie wall, a live blog's shell).
const ARTICLE_TEXT_MIN = 200;

// The page's article must be this much longer than the feed's preview, or it's the preview again (or a paywall teaser).
const LONGER_THAN_PREVIEW = 1.2;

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
 * @param html - The page's HTML.
 * @param pageUrl - Where the page was read from, after redirects; relative links resolve against it.
 * @param previewText - The feed's preview as text: the article must be longer.
 * @returns The article's safe HTML, or null when the page gave none.
 */
export async function extractArticle(html: string, pageUrl: string, previewText: string): Promise<string | null> {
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

    const { content } = await Defuddle(document as unknown as Parameters<typeof Defuddle>[0], pageUrl, { useAsync: false });
    const article = sanitizeFeedHtml(content, pageUrl);
    const textLength = htmlToText(article).length;

    return textLength >= ARTICLE_TEXT_MIN && textLength > previewText.length * LONGER_THAN_PREVIEW ? article : null;
}
