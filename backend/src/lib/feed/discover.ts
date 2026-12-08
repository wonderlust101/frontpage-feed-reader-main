import { Parser } from 'htmlparser2';
import { resolveUrl } from './urls';

interface RankedIcon {
    url: string;
    rank: number;
}

const FEED_TYPES: ReadonlySet<string> = new Set(['application/rss+xml', 'application/atom+xml']);
const ICON_RELS: ReadonlySet<string> = new Set(['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed']);
const MAX_ICON_LINKS = 3;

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

/**
 * Finds the icons a web page declares in its `<head>` (`icon`, `shortcut icon`, `apple-touch-icon`), best first:
 * SVG or `sizes="any"` first, then by the largest declared side, then links with no size, each group in page order.
 * Resolved against the page's `<base href>` or its URL. `mask-icon` and links in the body don't count.
 *
 * @param html - The page.
 * @param pageUrl - The page's final URL, after redirects.
 * @returns Up to 3 distinct absolute http(s) URLs; empty when the page declares none.
 * @example
 * findIconLinks('<head><link rel="icon" href="/f.png" sizes="32x32"></head>', 'https://a.example/')
 * // → ['https://a.example/f.png']
 */
export function findIconLinks(html: string, pageUrl: string): string[] {
    const headEnd = html.search(/<\/head\s*>|<body[\s>]/i);
    const head = headEnd === -1 ? html : html.slice(0, headEnd);
    let base = pageUrl;
    const icons: RankedIcon[] = [];

    const parser = new Parser({
        onopentag(name, attributes) {
            if (name === 'base' && attributes.href)
                base = resolveUrl(attributes.href, pageUrl) ?? base;

            const rels = (attributes.rel ?? '').toLowerCase().split(/\s+/);
            const url = name === 'link' && rels.some((rel) => ICON_RELS.has(rel)) ? resolveUrl(attributes.href, base) : null;

            if (url)
                icons.push({ url, rank: iconRank(url, attributes) });
        },
    });

    parser.write(head);
    parser.end();

    // Array.sort is stable, so equal ranks keep page order.
    const urls = icons.sort((a, b) => b.rank - a.rank).map((icon) => icon.url);

    return [...new Set(urls)].slice(0, MAX_ICON_LINKS);
}

/**
 * Ranks an icon link: Infinity for SVG or `sizes="any"`, else its largest declared side, else -1.
 *
 * @param url - The icon's resolved URL.
 * @param attributes - The `<link>`'s attributes.
 * @returns A number where bigger is better.
 */
function iconRank(url: string, attributes: Record<string, string>): number {
    const sizes = (attributes.sizes ?? '').toLowerCase();
    const type = (attributes.type ?? '').toLowerCase();

    if (sizes.includes('any') || type.includes('svg') || new URL(url).pathname.toLowerCase().endsWith('.svg'))
        return Infinity;

    const sides = [...sizes.matchAll(/(\d+)x(\d+)/g)].map((match) => Math.max(Number(match[1]), Number(match[2])));

    return Math.max(-1, ...sides);
}
