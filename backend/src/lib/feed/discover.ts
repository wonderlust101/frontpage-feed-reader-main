import { type Handler, Parser } from 'htmlparser2';
import { withinLimits } from './html-limits';
import { IMAGE_ALT_MAX, imageKey } from './image-keys';
import { htmlToText, truncate } from './text';
import { resolveUrl } from './urls';

interface RankedIcon {
    url: string;
    rank: number;
}

const FEED_TYPES: ReadonlySet<string> = new Set(['application/rss+xml', 'application/atom+xml']);
const ICON_RELS: ReadonlySet<string> = new Set(['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed']);
const MAX_ICON_LINKS = 3;
// security: the size pattern's time grows with the square of a long run of digits; real lists are under 100 characters.
const ICON_SIZES_MAX = 256;
// The size Apple asks sites for, so nearly every apple-touch-icon without a sizes attribute has it.
const APPLE_TOUCH_ICON_SIDE = 180;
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

    readPage(head, {
        onopentag(name, attributes) {
            if (name === 'base' && attributes.href)
                base = resolveUrl(attributes.href, pageUrl) ?? base;

            const rels = (attributes.rel ?? '').toLowerCase().split(/\s+/);
            const type = (attributes.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';

            if (name === 'link' && rels.includes('alternate') && FEED_TYPES.has(type))
                found = resolveUrl(attributes.href, base);
        },
    }, { isDone: () => found !== null, deadline: performance.now() + LINK_PARSE_BUDGET_MS });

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

    readPage(html, {
        onopentag(name, attributes) {
            if (name === 'base' && attributes.href)
                base = resolveUrl(attributes.href, pageUrl) ?? base;

            if (name !== 'a')
                return;

            const url = URL.parse(resolveUrl(attributes.href, base) ?? '');
            const path = url?.pathname.toLowerCase() ?? '';
            const type = (attributes.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';

            if (!url || SKIPPED_FEED_PATHS.test(path) || !(FEED_PATH.test(path) || FEED_TYPES.has(type)))
                return;

            url.hash = '';
            found.add(url.href);
        },
    }, { isDone: () => found.size >= MAX_BODY_FEED_LINKS, deadline: performance.now() + LINK_PARSE_BUDGET_MS });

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
    // One budget for both reads: the head, then the whole page for its JSON-LD.
    const deadline = performance.now() + PAGE_PARSE_BUDGET_MS;

    readPage(head, {
        onopentag(name, attributes) {
            const key = (attributes.property ?? attributes.name ?? '').toLowerCase();
            const text = htmlToText(withinLimits(attributes.content));

            if (name === 'meta' && DESCRIPTION_KEYS.includes(key) && text && !found.has(key))
                found.set(key, text);
        },
    }, { deadline });

    return DESCRIPTION_KEYS.map((key) => found.get(key)).find(Boolean) ?? jsonLdDescription(html, deadline);
}

// htmlparser2's list of open elements costs time per tag in proportion to its depth, so 256 KB of nested <div>s takes a
// quarter of a second to read; no real page nests this deep, so reading stops there.
const MAX_PAGE_DEPTH = 400;
// Some shapes stay slow under it (stray end tags 399 deep call no handler at all), so a page is also read for at most
// this long, checked after each chunk this size: the corpus's heaviest real pages take 6 ms.
const PAGE_PARSE_BUDGET_MS = 10;
// Looking for a site's feed or icons may take longer: it happens once, and a missed link means no feed or no icon.
const LINK_PARSE_BUDGET_MS = 100;
const PAGE_CHUNK = 8 * 1024;

// The lead paragraph is looked for only inside these (a page without them is a guess), and never inside these: site
// furniture, quotes (Hugging Face opens a post with a "best in dark mode" quote), and what a reader never sees ("This
// site works best with JavaScript", scripts). Nor inside an element hidden from screen readers; the hidden attribute
// doesn't count: React's streamed rendering sends the whole article in a hidden <div> that a script shows (Sportsnet).
const LEAD_SCOPES: ReadonlySet<string> = new Set(['main', 'article']);
const LEAD_SKIPPED: ReadonlySet<string> = new Set([
    'nav',
    'header',
    'footer',
    'aside',
    'figure',
    'figcaption',
    'blockquote',
    'form',
    'noscript',
    'template',
    'dialog',
    'script',
    'style',
    'textarea',
]);
// Shorter paragraphs are bylines and dates ("Posted on 3 December"); mostly-link ones are rows of links.
const LEAD_MIN_TEXT = 80;
const LEAD_MAX_LINK_SHARE = 0.5;

/** When {@link readPage} stops. */
interface ReadPageOptions {
    /** Checked after each tag; true stops the read. */
    isDone?: () => boolean;
    /** The `performance.now()` time past which the read stops; 10 ms from the call by default. */
    deadline?: number;
}

/**
 * Reads a page with htmlparser2's streaming parser, stopping once elements nest more than 400 deep, `isDone` says so or
 * the deadline passes. A stopped read ends paused, so no element left open is closed: a half-read paragraph never counts.
 *
 * @param html - The page, or its start.
 * @param handlers - The parser's callbacks.
 * @param options - When to stop.
 */
function readPage(html: string, handlers: Partial<Handler>, options: ReadPageOptions = {}): void {
    const { isDone = () => false, deadline = performance.now() + PAGE_PARSE_BUDGET_MS } = options;
    let depth = 0;
    let isStopped = false;
    const parser = new Parser({
        ...handlers,
        onopentag(name, attributes, isImplied) {
            handlers.onopentag?.(name, attributes, isImplied);
            isStopped ||= ++depth > MAX_PAGE_DEPTH || isDone();

            if (isStopped)
                parser.pause();
        },
        onclosetag(name, isImplied) {
            depth--;
            handlers.onclosetag?.(name, isImplied);
            isStopped ||= isDone();

            if (isStopped)
                parser.pause();
        },
    });

    for (let start = 0; start < html.length && !isStopped; start += PAGE_CHUNK) {
        parser.write(html.slice(start, start + PAGE_CHUNK));
        isStopped ||= performance.now() > deadline;
    }

    if (isStopped)
        parser.pause();

    parser.end();
}

/**
 * The first real paragraph of an article's page, for an item whose page gives no usable description: the first <p>
 * inside <main> or <article>, outside site furniture, quotes and what readers don't see, of at least 80 characters and at most
 * half link text.
 *
 * @param html - The page, or its start.
 * @returns The paragraph's text, entities decoded and spacing collapsed, or null.
 * @example
 * findLeadParagraph('<main><p>By Jane</p><p>The lead, long enough …</p></main>') // → 'The lead, long enough …'
 */
export function findLeadParagraph(html: string): string | null {
    const open = { scopes: 0, skipped: 0, links: 0 };
    // For each open element, whether it hides what it holds; htmlparser2 closes every element it opens.
    const hiding: boolean[] = [];
    const paragraph = { reading: false, text: '', linkText: '' };
    let lead: string | null = null;

    readPage(
        html,
        {
            onopentag(name, attributes) {
                const hides = LEAD_SKIPPED.has(name) || attributes['aria-hidden'] === 'true';

                hiding.push(hides);

                if (hides)
                    open.skipped++;
                else if (LEAD_SCOPES.has(name))
                    open.scopes++;
                else if (name === 'a')
                    open.links++;
                else if (name === 'br' && paragraph.reading)
                    paragraph.text += ' ';
                else if (name === 'p' && open.scopes > 0 && open.skipped === 0)
                    Object.assign(paragraph, { reading: true, text: '', linkText: '' });
            },
            ontext(text) {
                if (!paragraph.reading || open.skipped > 0)
                    return;

                paragraph.text += text;

                if (open.links > 0)
                    paragraph.linkText += text;
            },
            onclosetag(name) {
                if (hiding.pop())
                    open.skipped--;
                else if (LEAD_SCOPES.has(name))
                    open.scopes--;
                else if (name === 'a')
                    open.links = Math.max(0, open.links - 1);
                else if (name === 'p' && paragraph.reading) {
                    const text = paragraph.text.replace(/\s+/g, ' ').trim();
                    const linkLength = paragraph.linkText.replace(/\s+/g, ' ').trim().length;

                    paragraph.reading = false;

                    if (text.length >= LEAD_MIN_TEXT && linkLength <= text.length * LEAD_MAX_LINK_SHARE)
                        lead = text;
                }
            },
        },
        { isDone: () => lead !== null },
    );

    return lead;
}

// Where a page's <img> keeps its address: lazy loading moves it to data-src, and srcset lists one per size.
const IMAGE_SOURCES = ['src', 'data-src', 'data-lazy-src'];
const IMAGE_SOURCE_SETS = ['srcset', 'data-srcset'];
// A file name given as alt ("IMG_2041.JPG") describes nothing.
const FILE_NAME_ALT = /\.(?:jpe?g|png|webp|gif|avif|svg)$/i;
// Real srcsets list a dozen sizes; reading only this many keeps one hostile attribute inside the parse budget.
const SRCSET_MAX = 32;

/**
 * The alt text a page gives the wanted pictures ({@link imageKey}), cleaned: control characters become spaces, spacing
 * collapses, and it is cut to 300 characters. A page's alt="" stays (the author's "decorative"). A key the page shows
 * two different ways (two alts, or once with no alt or a file name as alt) gets nothing: two pictures can share a file
 * name, and no alt beats another picture's.
 *
 * @param html - The page, or its start.
 * @param wanted - The keys to find.
 * @returns Each found key's alt text.
 * @example
 * findImageAlts('<img src="/up/chart-300x200.png" alt="Sales">', new Set(['chart'])) // → Map { 'chart' → 'Sales' }
 */
export function findImageAlts(html: string, wanted: ReadonlySet<string>): Map<string, string> {
    // Each wanted key's alt as the page gives it; null where it shows the picture without a usable one.
    const alts = new Map<string, string | null>();
    const ambiguous = new Set<string>();

    readPage(html, {
        onopentag(name, attributes) {
            if (name !== 'img')
                return;

            const cleaned = attributes.alt === undefined ? null : truncate(attributes.alt.replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim(), IMAGE_ALT_MAX);
            const alt = cleaned === null || FILE_NAME_ALT.test(cleaned) ? null : cleaned;
            const sets = IMAGE_SOURCE_SETS.flatMap((set) => attributes[set]?.split(',', SRCSET_MAX).map((entry) => entry.trim().split(/\s+/)[0]) ?? []);

            for (const src of [...IMAGE_SOURCES.map((source) => attributes[source]), ...sets]) {
                const key = src ? imageKey(src) : null;

                if (!key || !wanted.has(key))
                    continue;

                if (alts.has(key) && alts.get(key) !== alt)
                    ambiguous.add(key);

                alts.set(key, alt);
            }
        },
    });

    return new Map([...alts].filter((entry): entry is [string, string] => entry[1] !== null && !ambiguous.has(entry[0])));
}

// A JSON-LD script larger than this isn't parsed (a page's article data is a few KB), and nesting is walked this deep.
const JSON_LD_MAX = 64 * 1024;
const JSON_LD_DEPTH = 4;

/**
 * The first description in a page's JSON-LD (schema.org data in <script type="application/ld+json">), for pages with no
 * meta description. Scripts over 64 KB and broken JSON are skipped.
 *
 * @param html - The page's HTML (the caller caps its size).
 * @param deadline - The `performance.now()` time past which reading stops.
 * @returns The description as text, or null.
 */
function jsonLdDescription(html: string, deadline: number): string | null {
    const scripts: string[] = [];
    let current: string | null = null;

    readPage(html, {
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
    }, { deadline });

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

    const own = !Array.isArray(value) && 'description' in value && typeof value.description === 'string' ? htmlToText(withinLimits(value.description)) : '';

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
 * SVG or `sizes="any"` first, then by the largest declared side (an `apple-touch-icon` with no size counts as 180), then
 * links with no size, each group in page order.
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
    // Browsers put links between </head> and <body> in the head too (Sportsnet's icons sit there).
    const bodyStart = html.search(/<body[\s>]/i);
    const headEnd = bodyStart === -1 ? html.search(/<\/head\s*>/i) : bodyStart;
    const head = headEnd === -1 ? html : html.slice(0, headEnd);
    let base = pageUrl;
    const icons: RankedIcon[] = [];

    readPage(head, {
        onopentag(name, attributes) {
            if (name === 'base' && attributes.href)
                base = resolveUrl(attributes.href, pageUrl) ?? base;

            const rels = (attributes.rel ?? '').toLowerCase().split(/\s+/);
            const url = name === 'link' && rels.some((rel) => ICON_RELS.has(rel)) ? resolveUrl(attributes.href, base) : null;

            if (url)
                icons.push({ url, rank: iconRank(url, attributes) });
        },
    }, { deadline: performance.now() + LINK_PARSE_BUDGET_MS });

    // Array.sort is stable, so equal ranks keep page order.
    const urls = icons.sort((a, b) => b.rank - a.rank).map((icon) => icon.url);

    return [...new Set(urls)].slice(0, MAX_ICON_LINKS);
}

/**
 * Ranks an icon link: Infinity for SVG or `sizes="any"`, else its largest declared side, else 180 for an
 * `apple-touch-icon` and -1 for any other.
 *
 * @param url - The icon's resolved URL.
 * @param attributes - The `<link>`'s attributes.
 * @returns A number where bigger is better.
 */
function iconRank(url: string, attributes: Record<string, string>): number {
    const sizes = (attributes.sizes ?? '').slice(0, ICON_SIZES_MAX).toLowerCase();
    const type = (attributes.type ?? '').toLowerCase();

    if (sizes.includes('any') || type.includes('svg') || new URL(url).pathname.toLowerCase().endsWith('.svg'))
        return Infinity;

    const sides = [...sizes.matchAll(/(\d+)x(\d+)/g)].map((match) => Math.max(Number(match[1]), Number(match[2])));

    if (sides.length > 0)
        return Math.max(...sides);

    return attributes.rel?.toLowerCase().includes('apple-touch-icon') ? APPLE_TOUCH_ICON_SIDE : -1;
}
