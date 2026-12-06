import { Parser } from 'htmlparser2';
import { resolveUrl } from './urls';

const FEED_TYPES: ReadonlySet<string> = new Set(['application/rss+xml', 'application/atom+xml']);

/**
 * Finds the feed a web page links to from its `<head>`: the first `<link rel="alternate">` of an RSS or Atom type,
 * resolved against the page's `<base href>` or its URL. Links in the body don't count.
 *
 * @param html - The page.
 * @param pageUrl - The page's final URL, after redirects.
 * @returns The feed's absolute http(s) URL, or null when the page links to none.
 * @example
 * findFeedLink('<head><link rel="alternate" type="application/rss+xml" href="/feed"></head>', 'https://a.example/')
 * // → 'https://a.example/feed'
 */
export function findFeedLink(html: string, pageUrl: string): string | null {
    const headEnd = html.search(/<\/head\s*>|<body[\s>]/i);
    const head = headEnd === -1 ? html : html.slice(0, headEnd);
    let base = pageUrl;
    let found: string | null = null;

    const parser = new Parser({
        onopentag(name, attributes) {
            if (found)
                return;

            if (name === 'base' && attributes.href)
                base = resolveUrl(attributes.href, pageUrl) ?? base;

            const rels = (attributes.rel ?? '').toLowerCase().split(/\s+/);
            const type = (attributes.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';

            if (name === 'link' && rels.includes('alternate') && FEED_TYPES.has(type))
                found = resolveUrl(attributes.href, base);
        },
    });

    parser.write(head);
    parser.end();

    return found;
}
