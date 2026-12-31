import sanitize from 'sanitize-html';
import { parseSrcset, stringifySrcset } from 'srcset';
import { CLUTTER_MAX_TEXT, hasClutterClass } from './boilerplate';
import { LINK_PROTOCOLS, resolveUrl } from './urls';

interface AddressGrowth {
    left: number;
}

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

const EMBED_HOSTS = ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'codepen.io', 'codesandbox.io'];

const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-presentation';

// Tags whose text is never content (code, styles, form options…): dropped along with the tag.
export const NON_TEXT_TAGS = ['script', 'style', 'textarea', 'option', 'noscript', 'template', 'title', 'head'];

// A <form> with at most this much text is a sign-up or search box and goes with its contents; a larger one is a page
// builder wrapping the article, so only its tag goes.
const FORM_MAX_TEXT = 400;
// A control's label is a few words ("Add to collection"); a longer button text is a heading or a sentence.
const BUTTON_MAX_WORDS = 6;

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

// Making short links absolute can turn a small article into a huge one ("b" becomes 2,000 characters). It may grow by this
// much, plus its own length: far more than any real one does.
const ADDRESS_GROWTH = 50_000;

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
 * and which become a link card, so nothing a feed could forge is stored. Past ADDRESS_GROWTH, a link keeps only its words
 * and a picture goes.
 * @param html - The HTML as the feed sent it.
 * @param baseUrl - What relative links resolve against (the item's link, else the site).
 * @returns The safe HTML, or '' when there was none.
 */
export function sanitizeFeedHtml(html: string | null | undefined, baseUrl?: string): string {
    if (!html)
        return '';

    // sanitize-html drops the class attribute before exclusiveFilter sees an element, so the clutter check reads it as the
    // tag opens; the filter gets the same attribute object back. shortcut: a tag transformTags rewrites (a, img) gets a
    // new object and isn't checked; containers (div, section, span, ul) never are.
    const clutter = new WeakSet<sanitize.Attributes>();
    // The same for a button's aria attributes, which the allowlist drops before the filter runs.
    const toggles = new WeakSet<sanitize.Attributes>();

    return sanitize(html, {
        // A form and a button are let in only so the filter below can weigh them: neither survives (nor does the read pass allow them).
        allowedTags: [...ALLOWED_TAGS, 'form', 'button'],
        allowedAttributes: ALLOWED_ATTRIBUTES,
        allowedClasses: FEED_HTML_RULES.allowedClasses,
        allowedSchemes: ALLOWED_SCHEMES,
        allowProtocolRelative: true,
        disallowedTagsMode: 'discard',
        nonTextTags: NON_TEXT_TAGS,
        transformTags: tagTransforms(baseUrl, { left: ADDRESS_GROWTH + html.length }),
        onOpenTag: (name, attribs) => {
            if (hasClutterClass(attribs.class))
                clutter.add(attribs);

            if (name === 'button' && ('aria-expanded' in attribs || 'aria-controls' in attribs))
                toggles.add(attribs);
        },
        // frame.text holds the text of everything inside the element, except non-text tags and what was dropped (an
        // unwrapped child's text is added by unwrap()).
        exclusiveFilter: (frame) => {
            if (frame.tag === 'form')
                return frame.text.trim().length <= FORM_MAX_TEXT || unwrap(frame);

            // A button that opens a section (an FAQ's question, an accordion's title) names what it opens: its text stays.
            // So does one whose text reads as content (a question, a sentence). Any other ("Print", "Sign up") is a control.
            if (frame.tag === 'button')
                return toggles.has(frame.attribs) || /\?\s*$/.test(frame.text) || frame.text.trim().split(/\s+/).length > BUTTON_MAX_WORDS
                    ? unwrap(frame)
                    : true;

            return (
                ((frame.tag === 'img' || frame.tag === 'iframe') && !frame.attribs.src) ||
                isTrackingPixel(frame) ||
                (clutter.has(frame.attribs) && frame.text.length <= CLUTTER_MAX_TEXT)
            );
        },
    })
        .replace(/<(p|div|span)>\s*<\/\1>/g, '')
        .trim();
}

/**
 * Unwraps an element in sanitize-html's filter: its tag goes, its contents stay. sanitize-html then returns before
 * adding the element's text to its parent's, so that is done here: a wrapper's text still counts when the parent is
 * weighed (a clutter block, a form).
 *
 * @param frame - The element's frame, already off sanitize-html's stack, so its parent is on top.
 * @returns 'excludeTag', sanitize-html's answer for "drop the tag, keep the contents".
 */
function unwrap(frame: sanitize.IFrame): 'excludeTag' {
    (frame as sanitize.IFrame & { updateParentNodeText?: () => void }).updateParentNodeText?.();

    return 'excludeTag';
}

/**
 * Whether an element is a tracking pixel: an image declared 1×1 (Medium's `medium.com/_/stat`, WordPress's stats), which
 * would tell the feed's host each time a reader opens the article.
 *
 * @param frame - sanitize-html's element.
 * @returns True for an `<img>` with width and height of 1 or less.
 */
function isTrackingPixel(frame: sanitize.IFrame): boolean {
    return frame.tag === 'img' && parseFloat(frame.attribs.width ?? '') <= 1 && parseFloat(frame.attribs.height ?? '') <= 1;
}

/**
 * sanitize-html's tag transforms: for each tag with URL or forced attributes, resolve its URLs, then apply its forced
 * attributes.
 *
 * @param baseUrl - What relative URLs resolve against.
 * @param growth - How many characters longer the article's URLs may still get; counted down.
 * @returns One transform per tag in URL_ATTRIBUTES or FORCED_ATTRIBUTES.
 */
function tagTransforms(baseUrl: string | undefined, growth: AddressGrowth): Record<string, sanitize.Transformer> {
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

                return { tagName, attribs: { ...withResolvedUrls(attribs, URL_ATTRIBUTES[tag] ?? [], baseUrl, growth), ...FORCED_ATTRIBUTES[tag] } };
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
 * @param growth - How many characters longer the article's URLs may still get; counted down.
 * @returns A copy with those URLs made absolute; unsafe or invalid ones, and ones past `growth`, removed.
 */
function withResolvedUrls(attribs: sanitize.Attributes, names: string[], baseUrl: string | undefined, growth: AddressGrowth): sanitize.Attributes {
    const result = { ...attribs };

    for (const name of names) {
        const value = result[name];

        if (value === undefined)
            continue;

        const resolved = name === 'srcset' ? resolveSrcset(value, baseUrl) : resolveUrl(value, baseUrl, LINK_PROTOCOLS);

        const longerBy = Math.max(0, (resolved?.length ?? 0) - value.length);

        if (resolved && longerBy <= growth.left) {
            growth.left -= longerBy;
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
