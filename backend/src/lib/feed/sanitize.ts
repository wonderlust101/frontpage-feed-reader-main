import sanitize from 'sanitize-html';
import { decode } from 'html-entities';
import { parseSrcset, stringifySrcset } from 'srcset';
import { LINK_PROTOCOLS, resolveUrl } from './urls';

const ALLOWED_TAGS = [
    'p',
    'br',
    'hr',
    'div',
    'span',
    'section',
    'article',
    'aside',
    'details',
    'summary',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'a',
    'ul',
    'ol',
    'li',
    'dl',
    'dt',
    'dd',
    'blockquote',
    'q',
    'cite',
    'abbr',
    'time',
    'em',
    'strong',
    'b',
    'i',
    'u',
    's',
    'del',
    'ins',
    'mark',
    'small',
    'sub',
    'sup',
    'pre',
    'code',
    'kbd',
    'samp',
    'var',
    'figure',
    'figcaption',
    'picture',
    'source',
    'img',
    'video',
    'audio',
    'track',
    'iframe',
    'table',
    'caption',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
    'colgroup',
    'col',
];

// truncate() ends at a word only when that still keeps more than this share of the allowed length.
const MIN_WORD_CUT_RATIO = 0.6;

const EMBED_HOSTS = ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'codepen.io', 'codesandbox.io'];

const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-presentation';

// Tags whose text is never content (code, styles, form options…): dropped along with the tag.
const NON_TEXT_TAGS = ['script', 'style', 'textarea', 'option', 'noscript', 'template', 'title', 'head'];

const ALLOWED_ATTRIBUTES: Record<string, sanitize.AllowedAttribute[]> = {
    // aria-label: the name feeds give a footnote's way back ("Back to text"), which is otherwise a bare "↩".
    a: ['href', 'title', 'name', 'rel', 'target', 'aria-label'],
    img: ['src', 'srcset', 'sizes', 'alt', 'title', 'width', 'height', 'loading'],
    source: ['src', 'srcset', 'sizes', 'type', 'media'],
    video: ['src', 'poster', 'controls', 'width', 'height'],
    audio: ['src', 'controls'],
    track: ['src', 'kind', 'srclang', 'label'],
    iframe: ['src', 'width', 'height', 'title', 'allowfullscreen', 'sandbox', 'loading', 'referrerpolicy'],
    abbr: ['title'],
    time: ['datetime'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan', 'scope'],
    ol: ['start', 'reversed', 'type'],
    code: ['class'],
    pre: ['class'],
    // id: what a footnote link ("#fn1") points at; the read pass prefixes it so it can't collide with the app's ids.
    '*': ['lang', 'dir', 'id'],
};

// The link schemes urls.ts accepts, without the trailing colon sanitize-html leaves off.
const ALLOWED_SCHEMES = [...LINK_PROTOCOLS].map((protocol) => protocol.replace(/:$/, ''));

// The attributes that hold URLs, each made absolute against the item's link and removed if unsafe.
const URL_ATTRIBUTES: Record<string, string[]> = {
    a: ['href'],
    img: ['src', 'srcset'],
    source: ['src', 'srcset'],
    video: ['src', 'poster'],
    audio: ['src'],
    track: ['src'],
    iframe: ['src'],
};

// Attributes set whatever the feed sent: links open in a new tab without leaking our page, images load lazily, embeds are sandboxed.
const FORCED_ATTRIBUTES: Record<string, sanitize.Attributes> = {
    a: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    img: { loading: 'lazy' },
    iframe: { sandbox: IFRAME_SANDBOX, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin' },
};

// The allowlist the read pass in images.links.ts applies again, last, to every article it sends.
export const FEED_HTML_RULES = {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedClasses: { code: [/^language-/], pre: [/^language-/] },
    allowedSchemes: ALLOWED_SCHEMES,
    nonTextTags: NON_TEXT_TAGS,
    embedHosts: EMBED_HOSTS,
    forcedAttributes: FORCED_ATTRIBUTES,
};

/**
 * Makes untrusted feed HTML safe to render: allowlisted tags, attributes and URL schemes; scripts, styles, event
 * handlers and unsafe URLs removed; links made absolute and opened in a new tab; embeds from any http(s) host,
 * sandboxed so they can't navigate our page.
 *
 * @remarks Embeds aren't limited to known hosts here: the read pass (`prepareArticleHtml`) decides which play inline
 * and which become a link card, so nothing a feed could forge is stored.
 * @param html - The HTML as the feed sent it.
 * @param baseUrl - What relative links resolve against (the item's link, else the site).
 * @returns The safe HTML, or '' when there was none.
 */
export function sanitizeFeedHtml(html: string | null | undefined, baseUrl?: string): string {
    if (!html)
        return '';

    return sanitize(html, {
        allowedTags: ALLOWED_TAGS,
        allowedAttributes: ALLOWED_ATTRIBUTES,
        allowedClasses: FEED_HTML_RULES.allowedClasses,
        allowedSchemes: ALLOWED_SCHEMES,
        allowProtocolRelative: true,
        disallowedTagsMode: 'discard',
        nonTextTags: NON_TEXT_TAGS,
        transformTags: tagTransforms(baseUrl),
        exclusiveFilter: (frame) => (frame.tag === 'img' || frame.tag === 'iframe') && !frame.attribs.src,
    })
        .replace(/<(p|div|span)>\s*<\/\1>/g, '')
        .trim();
}

/**
 * Turns HTML into plain text for titles and summaries: removes tags and the contents of scripts, styles and
 * captions, decodes entities like `&amp;`, and collapses spaces.
 *
 * @param html - The HTML.
 * @param max - Cut the text to this many characters with {@link truncate}.
 * @returns The text, or '' when there was none.
 * @example
 * htmlToText('<p>Tom &amp;amp; Jerry</p><p>Again</p>') // → 'Tom & Jerry Again'
 */
export function htmlToText(html: string | null | undefined, max?: number): string {
    if (!html)
        return '';

    // Block-level boundaries become spaces so "<p>a</p><p>b</p>" reads "a b", not "ab".
    const spaced = html.replace(/<(?:br|hr)\b[^>]*>|<\/(?:p|div|li|h[1-6]|blockquote|tr|td|th|dd|dt|pre|figure)>/gi, '$& ');

    const stripped = sanitize(spaced, {
        allowedTags: [],
        allowedAttributes: {},
        // Captions are dropped too: in a title or summary they'd read as part of the sentence.
        nonTextTags: [...NON_TEXT_TAGS, 'figcaption'],
    });

    // Decode twice to fix double-encoded entities like "&amp;amp;" that some feeds emit.
    const decoded = decode(decode(stripped));
    const text = decoded
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,;:!?)])/g, '$1')
        .trim();

    return max ? truncate(text, max) : text;
}

/**
 * Shortens text to at most `max` characters, at a word boundary when that keeps enough of it, and adds "…".
 *
 * @param text - The text.
 * @param max - The most characters to keep, "…" included.
 * @returns The text as it is when it fits, else cut without splitting an emoji in half.
 * @example
 * truncate('The quick brown fox jumps', 12) // → 'The quick…'
 */
export function truncate(text: string, max: number): string {
    if (text.length <= max)
        return text;

    // Emoji and other astral characters are two UTF-16 units; don't keep only the first half.
    const cut = text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '');
    const space = cut.lastIndexOf(' ');

    return `${(space > max * MIN_WORD_CUT_RATIO ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

/**
 * sanitize-html's tag transforms: for each tag with URL or forced attributes, resolve its URLs, then apply its forced
 * attributes.
 *
 * @param baseUrl - What relative URLs resolve against.
 * @returns One transform per tag in URL_ATTRIBUTES or FORCED_ATTRIBUTES.
 */
function tagTransforms(baseUrl: string | undefined): Record<string, sanitize.Transformer> {
    const tags = new Set([...Object.keys(URL_ATTRIBUTES), ...Object.keys(FORCED_ATTRIBUTES)]);

    return Object.fromEntries(
        [...tags].map((tag) => [
            tag,
            (tagName: string, attribs: sanitize.Attributes) => {
                if (tag === 'a') {
                    // An in-page link (a footnote, also written as the item's own address plus "#fn1") stays a
                    // fragment, opened in this tab; an anchor without an href (<a name>) is a target, not a link.
                    const href = selfFragment(attribs.href, baseUrl) ?? attribs.href;

                    if (href === undefined || isFragment(href))
                        return { tagName, attribs: withoutTarget(href === undefined ? attribs : { ...attribs, href }) };
                }

                return { tagName, attribs: { ...withResolvedUrls(attribs, URL_ATTRIBUTES[tag] ?? [], baseUrl), ...FORCED_ATTRIBUTES[tag] } };
            },
        ]),
    );
}

/**
 * Whether a link points inside the page it's in ("#fn1").
 *
 * @param href - The link's href, if any.
 * @returns True for a fragment-only link.
 */
export function isFragment(href: string | undefined): href is string {
    return href?.startsWith('#') === true && href.length > 1;
}

/**
 * The fragment of a link that points at the item's own page ("https://site/post#fn1" in the post itself).
 *
 * @param href - The link's href, if any.
 * @param baseUrl - The item's link.
 * @returns "#fn1" for such a link; undefined for any other.
 */
function selfFragment(href: string | undefined, baseUrl: string | undefined): string | undefined {
    if (!href || !baseUrl || isFragment(href))
        return undefined;

    const link = URL.parse(href, baseUrl);
    const page = URL.parse(baseUrl);

    if (!link || !page || link.hash.length < 2)
        return undefined;

    return link.origin === page.origin && link.pathname === page.pathname && link.search === page.search ? link.hash : undefined;
}

/**
 * A link's attributes without a target or rel: an in-page link opens in this tab.
 *
 * @param attribs - The link's attributes.
 * @returns A copy without `target` and `rel`.
 */
export function withoutTarget(attribs: sanitize.Attributes): sanitize.Attributes {
    return Object.fromEntries(Object.entries(attribs).filter(([name]) => name !== 'target' && name !== 'rel'));
}

/**
 * A tag's attributes with its URL attributes resolved.
 *
 * @param attribs - The tag's attributes.
 * @param names - Which of them hold URLs (href, src, srcset, poster).
 * @param baseUrl - What relative URLs resolve against.
 * @returns A copy with those URLs made absolute; unsafe or invalid ones removed.
 */
function withResolvedUrls(attribs: sanitize.Attributes, names: string[], baseUrl?: string): sanitize.Attributes {
    const result = { ...attribs };

    for (const name of names) {
        const value = result[name];

        if (value === undefined)
            continue;

        const resolved = name === 'srcset' ? resolveSrcset(value, baseUrl) : resolveUrl(value, baseUrl, LINK_PROTOCOLS);

        if (resolved) {
            result[name] = resolved;
        } else {
            delete result[name];
        }
    }

    return result;
}

/**
 * Resolves every URL in a `srcset` and drops unsafe ones; a package parses it, since URLs may contain commas.
 *
 * @param value - The srcset attribute.
 * @param baseUrl - What relative URLs resolve against.
 * @returns The srcset with absolute, safe URLs, or null when none are left.
 */
function resolveSrcset(value: string, baseUrl?: string): string | null {
    const candidates = parseSrcset(value).flatMap((candidate) => {
        const url = resolveUrl(candidate.url, baseUrl, LINK_PROTOCOLS);

        return url ? [{ ...candidate, url }] : [];
    });

    return candidates.length > 0 ? stringifySrcset(candidates) : null;
}
