import { Parser } from 'htmlparser2';
import { htmlToText } from './sanitize';
import { resolveUrl } from './urls';

interface RankedIcon {
    url: string;
    rank: number;
}

const FEED_TYPES: ReadonlySet<string> = new Set(['application/rss+xml', 'application/atom+xml']);
const ICON_RELS: ReadonlySet<string> = new Set(['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed']);
const MAX_ICON_LINKS = 3;
// Each body link costs a request while the reader waits on Add feed, so a page full of .xml links stays cheap.
const MAX_BODY_FEED_LINKS = 3;
const FEED_PATH = /\/(?:feed|rss|atom)\/?$|\.(?:rss|atom|xml)$/;
const SKIPPED_FEED_PATHS = /sitemap|comments/;
// Best first: a page's own link-preview text, then Twitter's copy of it, then its search-engine description.
const DESCRIPTION_KEYS = ['og:description', 'twitter:description', 'description'];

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
 * Finds feed links in a web page's body, for a page with none in its `<head>`: `<a href>`s whose path ends like a feed
 * (`/feed`, `/rss`, `/atom`, `.rss`, `.atom`, `.xml`) or that are typed RSS or Atom. Sitemaps and comment feeds are
 * skipped.
 *
 * @param html - The page.
 * @param pageUrl - The page's final URL, after redirects.
 * @returns Up to 3 distinct absolute http(s) URLs, in page order, without their #fragment; empty when there are none.
 * @example
 * findBodyFeedLinks('<body><a href="/feed/rss/">RSS</a></body>', 'https://a.example/') // → ['https://a.example/feed/rss/']
 */
export function findBodyFeedLinks(html: string, pageUrl: string): string[] {
    let base = pageUrl;
    const found = new Set<string>();

    const parser = new Parser({
        onopentag(name, attributes) {
            if (name === 'base' && attributes.href)
                base = resolveUrl(attributes.href, pageUrl) ?? base;

            if (name !== 'a' || found.size >= MAX_BODY_FEED_LINKS)
                return;

            const url = URL.parse(resolveUrl(attributes.href, base) ?? '');
            const path = url?.pathname.toLowerCase() ?? '';
            const type = (attributes.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';

            if (!url || SKIPPED_FEED_PATHS.test(path) || !(FEED_PATH.test(path) || FEED_TYPES.has(type)))
                return;

            url.hash = '';
            found.add(url.href);
        },
    });

    parser.write(html);
    parser.end();

    return [...found];
}

/**
 * Reads the one-line description a web page gives for link previews, from its `<head>`: `og:description`, else
 * `twitter:description`, else `<meta name="description">`. Text only: entities decoded, any markup removed.
 *
 * @param html - The page, or its start.
 * @returns The description, or null when the page gives none.
 * @example
 * findPageDescription('<head><meta property="og:description" content="A blurb."></head>') // → 'A blurb.'
 */
export function findPageDescription(html: string): string | null {
    const headEnd = html.search(/<\/head\s*>|<body[\s>]/i);
    const head = headEnd === -1 ? html : html.slice(0, headEnd);
    const found = new Map<string, string>();

    const parser = new Parser({
        onopentag(name, attributes) {
            const key = (attributes.property ?? attributes.name ?? '').toLowerCase();
            const text = htmlToText(attributes.content);

            if (name === 'meta' && DESCRIPTION_KEYS.includes(key) && text && !found.has(key))
                found.set(key, text);
        },
    });

    parser.write(head);
    parser.end();

    return DESCRIPTION_KEYS.map((key) => found.get(key)).find(Boolean) ?? jsonLdDescription(html);
}

// A JSON-LD script larger than this isn't parsed (a page's article data is a few KB), and nesting is walked this deep.
const JSON_LD_MAX = 64 * 1024;
const JSON_LD_DEPTH = 4;

/**
 * The first description in a page's JSON-LD (schema.org data in <script type="application/ld+json">), for pages with no
 * meta description. Scripts over 64 KB and broken JSON are skipped.
 *
 * @param html - The page's HTML (the caller caps its size).
 * @returns The description as text, or null.
 */
function jsonLdDescription(html: string): string | null {
    const scripts: string[] = [];
    let current: string | null = null;

    const parser = new Parser({
        onopentag(name, attributes) {
            current = name === 'script' && attributes.type?.trim().toLowerCase() === 'application/ld+json' ? '' : null;
        },
        ontext(text) {
            if (current !== null && current.length <= JSON_LD_MAX)
                current += text;
        },
        onclosetag(name) {
            if (name === 'script' && current !== null && current.length <= JSON_LD_MAX)
                scripts.push(current);

            current = null;
        },
    });

    parser.write(html);
    parser.end();

    for (const script of scripts) {
        try {
            const description = findDescription(JSON.parse(script), JSON_LD_DEPTH);

            if (description)
                return description;
        } catch {
            // Broken JSON-LD is common on real pages; the next script may be fine.
        }
    }

    return null;
}

/**
 * The first non-empty "description" string in parsed JSON-LD: in the object itself, then its arrays and objects
 * (\@graph included), at most `depth` levels down.
 *
 * @param value - Parsed JSON.
 * @param depth - How many more levels to look into.
 * @returns The description as text, or null.
 */
function findDescription(value: unknown, depth: number): string | null {
    if (depth < 0 || !value || typeof value !== 'object')
        return null;

    const own = !Array.isArray(value) && 'description' in value && typeof value.description === 'string' ? htmlToText(value.description) : '';

    if (own)
        return own;

    for (const child of Object.values(value)) {
        const found = findDescription(child, depth - 1);

        if (found)
            return found;
    }

    return null;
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
