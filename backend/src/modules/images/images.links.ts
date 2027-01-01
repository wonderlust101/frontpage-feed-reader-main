import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { encode } from 'html-entities';
import { DomUtils, parseDocument } from 'htmlparser2';
import sanitize from 'sanitize-html';
import { DEPLOYMENTS } from '@frontpage/shared';
import { env } from '../../config/env';
import { type CleanArticleOptions, cleanArticle, socialPostUrl } from '../../lib/feed/article-cleanup';
import { withinDepth } from '../../lib/feed/html-limits';
import { imageKey } from '../../lib/feed/image-keys';
import { FEED_HTML_RULES, isFragment, withoutTarget } from '../../lib/feed/sanitize';
import { resolveUrl } from '../../lib/feed/urls';
import type { FrameSize } from '../../lib/images/process';
import { dropExtraPictures } from './images.sizes';

export type ProxiedKind = 'thumbnail' | 'full' | 'still';

/** What the reader knows about an article: what its cleanup needs, and the alt text its page gave. */
export interface ReaderOptions extends CleanArticleOptions {
    /** Alt text from the article's page for images its feed left without, by picture key ({@link imageKey}). */
    imageAlts?: Readonly<Record<string, string>> | null;
    /** Sizes we have seen, by the image's address, for images its feed gave none ({@link readImageSizes}). */
    imageSizes?: ReadonlyMap<string, FrameSize>;
}

/** What a screen reader hears for an image neither the feed nor its page described. */
export const UNDESCRIBED_IMAGE_ALT = 'Image with no description';

type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];
type MediaKind = 'video' | 'audio' | 'embed';

const API_BASE = env.AUTH_URL ?? DEPLOYMENTS.local.apiUrl;

// 16 bytes of HMAC, base64url: enough to make a link unguessable, short enough for a URL.
const SIGNATURE_LENGTH = 22;

// A separate key derived from AUTH_SECRET, so image links never share a key with sessions. The fallback only applies locally.
const KEY = Buffer.from(hkdfSync('sha256', env.AUTH_SECRET ?? 'local-image-links', '', 'frontpage-image-links', 32));

// An average adult silent-reading speed for non-fiction (Brysbaert, 2019: 238), rounded down for articles with code.
const WORDS_PER_MINUTE = 230;

// Every image and still the read pass keeps starts with this: anything else bypassed stage 1.
const PROXY_PREFIX = `${new URL(API_BASE).origin}/api/images/`;

const YOUTUBE_HOSTS = new Set(['www.youtube.com', 'youtube.com']);

const CARD_TEXT: Record<MediaKind, { lead: string; reason: string }> = {
    video: { lead: 'Watch', reason: 'Video' },
    audio: { lead: 'Listen', reason: 'Audio' },
    embed: { lead: 'Open', reason: 'Player' },
};

// sanitize-html prints a value outside this list as a bare `data-media`, so the frontend styles only these exact values.
const DATA_MEDIA = { name: 'data-media', multiple: false, values: ['video', 'audio', 'embed'] };

// The prefix a feed's ids and the in-page links to them get, so neither can match an id of the app's own.
const FEED_ID_PREFIX = 'feed-';

const FORCED_TRANSFORMS: Record<string, sanitize.Transformer> = {
    ...Object.fromEntries(Object.entries(FEED_HTML_RULES.forcedAttributes).map(([tag, attribs]) => [tag, sanitize.simpleTransform(tag, attribs)])),
    // An in-page link (a footnote) stays in this tab and an anchor without an href is no link; every other link gets the
    // forced new tab.
    a: (tagName, attribs) =>
        attribs.href === undefined || isFragment(attribs.href)
            ? { tagName, attribs: withoutTarget(attribs) }
            : { tagName, attribs: { ...attribs, ...FEED_HTML_RULES.forcedAttributes.a } },
};

// The ingest allowlist without players (each is a card or gone by now) and with only the image attributes we set.
// Exported for the tests, which run it on input stage 1 would have rewritten.
export const READ_RULES: sanitize.IOptions = {
    allowedTags: FEED_HTML_RULES.allowedTags.filter((tag) => !['video', 'audio', 'track'].includes(tag)),
    allowedAttributes: {
        ...FEED_HTML_RULES.allowedAttributes,
        a: [...FEED_HTML_RULES.allowedAttributes.a ?? [], DATA_MEDIA],
        figure: [DATA_MEDIA],
        img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
        source: ['srcset', 'media'],
    },
    allowedClasses: FEED_HTML_RULES.allowedClasses,
    allowedSchemes: FEED_HTML_RULES.allowedSchemes,
    // YouTube is rewritten to its no-cookie host in stage 1, so only the final hosts pass here.
    allowedIframeHostnames: FEED_HTML_RULES.embedHosts.filter((host) => !YOUTUBE_HOSTS.has(host)),
    // <source> is a void element; without this sanitize-html writes a stray </source>.
    selfClosing: [...sanitize.defaults.selfClosing, 'source'],
    disallowedTagsMode: 'discard',
    nonTextTags: FEED_HTML_RULES.nonTextTags,
    transformTags: FORCED_TRANSFORMS,
    // An outside image or still that got here without stage 1 would load without the proxy, so it goes.
    exclusiveFilter: (frame) =>
        ((frame.tag === 'img' || frame.tag === 'iframe') && !frame.attribs.src) ||
        (frame.tag === 'img' && !frame.attribs.src?.startsWith(PROXY_PREFIX)) ||
        (frame.tag === 'source' && !frame.attribs.srcset?.startsWith(PROXY_PREFIX)),
};

/**
 * The link to a feed's stored icon.
 *
 * @param feedId - The feed's id.
 * @param iconHash - The icon's content hash, or null when the feed has none.
 * @returns The absolute link, or null without a hash.
 */
export function iconLink(feedId: string, iconHash: string | null): string | null {
    return iconHash ? new URL(`/api/images/icons/${feedId}/${iconHash}`, API_BASE).href : null;
}

/**
 * The signed link through which the client loads an outside image.
 *
 * @param kind - A small stored thumbnail, or the full image fetched on demand.
 * @param sourceUrl - The image's address as the feed wrote it.
 * @returns The absolute link, or null when the source is missing or not an http(s) URL.
 */
export function proxiedLink(kind: ProxiedKind, sourceUrl: string | null): string | null {
    const url = resolveUrl(sourceUrl);

    if (!url || url.length > 2048)
        return null;

    const link = new URL(`/api/images/${kind}`, API_BASE);

    link.searchParams.set('url', url);
    link.searchParams.set('sig', sign(kind, url));

    return link.href;
}

/**
 * Checks that a link was made by {@link proxiedLink}, so the routes never fetch an address a visitor made up.
 *
 * @param kind - The kind the link was asked for.
 * @param sourceUrl - The `url` the link carries.
 * @param sig - The `sig` the link carries.
 * @returns True when the signature matches; false for any other signature, of any length.
 */
export function hasValidSignature(kind: ProxiedKind, sourceUrl: string, sig: string): boolean {
    const expected = Buffer.from(sign(kind, sourceUrl));
    const given = Buffer.from(sig);

    // timingSafeEqual throws on unequal lengths.
    return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Gets stored article HTML ready to send: cleaned again by today's allowlist, every image through the proxy with a
 * still frame for reduced motion, YouTube on its no-cookie host, players we can't show turned into link cards, and
 * the reading time counted.
 *
 * @remarks Runs on every read, so allowlist fixes reach old articles too. Two stages: htmlparser2 reshapes the HTML
 * (sanitize-html can't wrap or insert elements), then sanitize-html runs last, so everything sent has passed the
 * allowlist. Never run it on its own output: a second pass would proxy our own links again. An article nested too deep
 * to read (stored before saving refused them) is sent without its text.
 * @param storedHtml - The article HTML as stored at ingest.
 * @param options - What the cleanup step knows about the article: its own page.
 * @returns The HTML to send, and the minutes it takes to read (at least 1).
 */
export function prepareArticleHtml(storedHtml: string, options: ReaderOptions = {}): { html: string; readingMinutes: number } {
    let words = 0;
    const html = sanitize(reshapeArticle(withinDepth(storedHtml) ?? '', options), {
        ...READ_RULES,
        textFilter: (text) => {
            words += text.match(/\S+/g)?.length ?? 0;

            return text;
        },
    });

    return { html, readingMinutes: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)) };
}

/**
 * Stage 1 of {@link prepareArticleHtml}: turns players into cards, embeds into their safe form and images into
 * pictures, and removes the feed's own `data-media`, `<source>` and `<picture>` so only ours remain.
 *
 * @param storedHtml - The article HTML as stored.
 * @param options - Passed to the cleanup step.
 * @returns The reshaped HTML, not yet safe to send.
 */
function reshapeArticle(storedHtml: string, options: ReaderOptions): string {
    const document = parseDocument(storedHtml);

    dropExtraPictures(document);

    const elements = DomUtils.getElementsByTagName(() => true, document);
    const taken = new Set(elements.flatMap(({ name, attribs }) => (name === 'a' ? [attribs.id, attribs.name] : [attribs.id]).filter((id) => id !== undefined)));
    const used = new Map<string, number>();

    // Document order: a player and a <picture> are handled before the <source> and <img> inside them.
    for (const element of elements) {
        delete element.attribs['data-media'];

        // The feed's ids (footnote targets) and the in-page links to them get a prefix, so none can match an app id.
        if (element.attribs.id)
            element.attribs.id = `${FEED_ID_PREFIX}${uniqueId(element.attribs.id, used, taken)}`;
        // An older footnote marks its target with <a name>: it becomes the same prefixed id.
        else if (element.name === 'a' && element.attribs.name)
            element.attribs.id = `${FEED_ID_PREFIX}${uniqueId(element.attribs.name, used, taken)}`;

        if (element.name === 'a')
            delete element.attribs.name;

        // Decoded, so "#fn%C3%A9" finds id "fné" (the browser matches the decoded form too).
        if (element.name === 'a' && isFragment(element.attribs.href)) {
            element.attribs.href = `#${FEED_ID_PREFIX}${decodeFragment(element.attribs.href.slice(1))}`;

            // A footnote's way back is often a bare arrow; one stored without the feed's own name gets one.
            if (!element.attribs['aria-label'] && BACK_ARROW.test(DomUtils.textContent(element)))
                element.attribs['aria-label'] = 'Back to the text';
        }

        if (element.name === 'video' || element.name === 'audio') {
            replaceWithCard(element, element.name, element.attribs.src ?? DomUtils.getElementsByTagName('source', element)[0]?.attribs.src);
        } else if (element.name === 'iframe') {
            reshapeEmbed(element);
        } else if (element.name === 'picture') {
            unwrapPicture(element);
        } else if (element.name === 'source') {
            DomUtils.removeElement(element);
        } else if (element.name === 'img') {
            describeFromPage(element, options.imageAlts);
            keepRoomFor(element, options.imageSizes);
            wrapInPicture(element);
        } else if (element.name === 'blockquote') {
            const post = socialPostUrl(element);

            if (post)
                cardForPost(element, post);
        }
    }

    unwrapDeadFragments(document);
    nameImageLinks(document);
    nameUndescribedImages(document);

    cleanAndTidy(document, options, elements.length);
    shiftHeadings(document);

    return DomUtils.getOuterHTML(document);
}

/**
 * Runs the cleanup ({@link cleanArticle}) and fixes the spacing around it: no blank filler, and loose lines as paragraphs.
 * An article over TIDY_MAX_ELEMENTS gets the cleanup alone.
 *
 * @param document - The parsed article, changed in place.
 * @param options - Passed to the cleanup.
 * @param elementCount - How many elements it has.
 */
function cleanAndTidy(document: ReturnType<typeof parseDocument>, options: ReaderOptions, elementCount: number): void {
    if (elementCount > TIDY_MAX_ELEMENTS) {
        cleanArticle(document, options);

        return;
    }

    dropBlankFiller(document);
    // Loose lines become paragraphs before the cleanup, so it sees a sign-off sent as loose text (MacRumors) as a block.
    wrapLooseInline(document);
    cleanArticle(document, options);
    // Again: the cleanup can empty a list item or a quote ("Advertisement" alone in it).
    dropBlankFiller(document);
}

/**
 * Picks the id an element of the article gets, so no two share one: its own the first time, and for a repeat the
 * first `<id>-<n>` (n from 2) that nothing in the article uses. In-page links keep pointing at the first copy.
 *
 * @param id - The id (or `<a name>`) the feed gave the element.
 * @param used - Each id given out so far in this article, with the last number its repeats took (1 for none); updated.
 * @param taken - Every id and `<a name>` the feed used in the article, so a repeat's number never matches one of them.
 * @returns The id to use, before the prefix.
 */
function uniqueId(id: string, used: Map<string, number>, taken: ReadonlySet<string>): string {
    const last = used.get(id);

    if (last === undefined) {
        used.set(id, 1);

        return id;
    }

    // Counting on from the last repeat keeps a hostile feed's thousands of copies linear. Only `taken` needs checking:
    // a numbered id is never one the feed used, and two numbered ids match only if their ids and numbers both do.
    let n = last + 1;

    while (taken.has(`${id}-${n}`))
        n++;

    used.set(id, n);

    return `${id}-${n}`;
}

const BLOCK_TAGS = new Set(['address', 'article', 'aside', 'blockquote', 'dl', 'div', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
const BLANK = /^[\s\u00a0]*$/;
// The loose text (links aside) of an embedded post's attribution: "— Jane Doe (@jane)" or Reddit's " by … in …".
// Tested on text with its spaces collapsed: runs of them would make the pattern try every split.
const POST_ATTRIBUTION = /^(?:[—–-] ?[^()]{0,80}\(@\w{1,30}\)|(?:(?:submitted )?by|in|from| )*)$/i;
// The post card's own wording: an embedded post isn't a player.
const POST_CARD_TEXT = { lead: 'Open post', reason: "Post · embedded posts don't load inside Frontpage" };
// Tidying blank lines and loose text costs the square of an article's elements, so a huge one keeps its own spacing: two
// of 18,921 real articles have more, the largest 40,745.
const TIDY_MAX_ELEMENTS = 25_000;
// Elements that say nothing once they hold no text: an empty one is dropped.
const EMPTY_DROPPED = new Set(['p', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote']);
// Blocks whose own content is lines of text: a <br> at its very start or end breaks nothing.
const LINE_PARENTS = new Set([...BLOCK_TAGS, 'dd', 'dt', 'figcaption', 'li', 'td', 'th']);

/**
 * Shifts the article's headings so its highest level is h2, keeping their steps: the page's own title is the h1, and
 * feeds start their sections at h2, h3 or h4. Shifting down from h1 merges h5 and h6 into h6.
 *
 * @param document - The parsed article, changed in place.
 */
function shiftHeadings(document: ReturnType<typeof parseDocument>): void {
    const headings = DomUtils.getElementsByTagName((name) => /^h[1-6]$/.test(name), document);
    const top = Math.min(...headings.map((heading) => Number(heading.name[1])));

    if (headings.length === 0 || top === 2)
        return;

    for (const heading of headings)
        heading.name = `h${Math.min(6, Number(heading.name[1]) - top + 2)}`;
}

// Containers that hold blocks; loose inline content beside those blocks gets its own paragraph.
const WRAP_PARENTS = new Set(['article', 'aside', 'blockquote', 'div', 'section']);

/**
 * Wraps loose inline content that sits among blocks (a bare "Read more" link after the last paragraph) in a `<p>`,
 * so the reader spaces it like any paragraph instead of drawing it flush under the block before it.
 *
 * @remarks A container with no block children is left alone, and embeds and media cards count as blocks.
 * @param document - The parsed article, changed in place.
 */
function wrapLooseInline(document: ReturnType<typeof parseDocument>): void {
    type Node = Element['children'][number];
    const isBlockish = (node: Node) => 'name' in node && (BLOCK_TAGS.has(node.name) || node.name === 'iframe' || ('attribs' in node && 'data-media' in node.attribs));
    const isBlank = (node: Node) => 'data' in node && !('name' in node) && BLANK.test(node.data);
    const containers = [document, ...DomUtils.getElementsByTagName((name) => WRAP_PARENTS.has(name), document)];

    for (const container of containers) {
        const children = [...container.children];

        if (!children.some(isBlockish))
            continue;

        let run: Node[] = [];
        const wrap = () => {
            while (run.length > 0 && isBlank(run[0]!))
                run.shift();

            while (run.length > 0 && isBlank(run.at(-1)!))
                run.pop();

            if (run.length > 0) {
                const paragraph = parseFragment('<p></p>');

                DomUtils.prepend(run[0]!, paragraph);

                for (const node of run)
                    DomUtils.appendChild(paragraph, node);
            }

            run = [];
        };

        for (const child of children) {
            if (isBlockish(child))
                wrap();
            else
                run.push(child);
        }

        wrap();
    }
}

/**
 * Removes the padding feeds put between blocks, which a reader draws as blank lines: `&nbsp;`-only text beside a
 * block, and paragraphs, captions, headings, list items and quotes holding nothing but spaces and line breaks. An
 * `&nbsp;` between inline words is spacing, so it stays.
 *
 * @param document - The parsed article, changed in place.
 */
function dropBlankFiller(document: ReturnType<typeof parseDocument>): void {
    type Node = Element['children'][number];
    // Elements carry a name, text carries data (comments too, but the sanitizer drops those).
    const isBlankText = (node: Node) => 'data' in node && !('name' in node) && BLANK.test(node.data);
    const isBlock = (node: Element | null) => node !== null && BLOCK_TAGS.has(node.name);

    // Innermost first, so a quote that only held an empty paragraph is empty in its turn.
    for (const element of DomUtils.getElementsByTagName((name) => EMPTY_DROPPED.has(name), document).reverse()) {
        if (element.children.every((child) => isBlankText(child) || ('name' in child && child.name === 'br'))) {
            DomUtils.removeElement(element);
        }
    }

    const filler = DomUtils.filter((node) => isBlankText(node as Node) && 'data' in node && node.data.includes('\u00a0'), document);

    for (const text of filler) {
        if (isBlock(DomUtils.prevElementSibling(text)) || isBlock(DomUtils.nextElementSibling(text))) {
            DomUtils.removeElement(text);
        }
    }

    // A <br> only breaks a line between inline content. Beside a block, or at the start or end of a block's own content,
    // it draws an empty line on top of the gap between blocks.
    const isBreak = (node: Node): node is Element => 'name' in node && node.name === 'br';
    const isSpace = (node: Node) => 'data' in node && !('name' in node) && /^\s*$/.test(node.data);
    const atEdge = (sibling: Node | null, parent: Element['parent']) =>
        sibling === null ? !parent || !('name' in parent) || LINE_PARENTS.has(parent.name) : 'name' in sibling && BLOCK_TAGS.has(sibling.name);
    const seen = new Set<Element>();

    // By run (breaks with only spaces between them), since all of one stand between the same two neighbours: looking for
    // those from each break took the square of a run's length.
    for (const first of DomUtils.getElementsByTagName('br', document)) {
        if (seen.has(first))
            continue;

        const run = [first];
        let before = first.prev;
        let after = first.next;

        while (before && isSpace(before))
            before = before.prev;

        for (; after && (isSpace(after) || isBreak(after)); after = after.next) {
            if (isBreak(after))
                run.push(after);
        }

        run.forEach((lineBreak) => seen.add(lineBreak));

        if (atEdge(before, first.parent) || atEdge(after, first.parent))
            run.forEach((lineBreak) => DomUtils.removeElement(lineBreak));
    }
}

/**
 * Turns an embedded tweet or Reddit post into its text and a card to the post: the quote keeps its paragraphs, and its
 * loose attribution ("— Jane Doe (@jane) December 3, 2026") goes. A post that was only links becomes the card alone,
 * and one written without paragraphs keeps its text.
 *
 * @param blockquote - The embed's <blockquote>, changed in place.
 * @param post - The post's address.
 */
function cardForPost(blockquote: Element, post: string): void {
    const loose = blockquote.children.filter((child) => !('name' in child) || !BLOCK_TAGS.has(child.name));
    const ownText = loose
        .filter((child) => !('name' in child) || child.name !== 'a')
        .map((child) => DomUtils.textContent(child))
        .join('');

    // Only an attribution goes; loose text of any other shape is the post's own words ("Ship it today. — @ceo").
    if (POST_ATTRIBUTION.test(ownText.replace(/\s+/g, ' ').trim())) {
        for (const child of loose)
            DomUtils.removeElement(child);
    }

    const placeholder = parseFragment('<span></span>');

    DomUtils.append(blockquote, placeholder);
    replaceWithCard(placeholder, 'embed', post, POST_CARD_TEXT);

    if (blockquote.children.length === 0)
        DomUtils.removeElement(blockquote);
}

/**
 * Replaces a player with a card that links to its media, or removes it when the address isn't a usable http(s) URL.
 *
 * @remarks A player inside an `<a>` or `<p>` gets its card placed after that parent, so the markup stays valid.
 * @param element - The `video`, `audio` or `iframe`.
 * @param kind - Which card to make.
 * @param src - The media's address.
 * @param wording - The card's own lead and reason, in place of the player wording (an embedded post).
 */
function replaceWithCard(element: Element, kind: MediaKind, src: string | undefined, wording?: { lead: string; reason: string }): void {
    const url = resolveUrl(src);

    if (!url) {
        DomUtils.removeElement(element);

        return;
    }

    const { lead, reason } = wording ?? { ...CARD_TEXT[kind], reason: `${CARD_TEXT[kind].reason} · this player can't play inside Frontpage` };
    const host = new URL(url).hostname.replace(/^www\./, '');
    const text = `<strong>${lead} on ${encode(host)}</strong> <span>${reason}</span>`;
    const poster = kind === 'video' ? proxiedLink('full', element.attribs.poster ?? null) : null;
    const card = kind === 'video'
        ? `<figure data-media="video">${poster ? `<img src="${encode(poster)}" alt="" loading="lazy">` : ''}<a href="${encode(url)}">${text}</a></figure>`
        : `<a href="${encode(url)}" data-media="${kind}">${text}</a>`;

    const container = element.parent && 'name' in element.parent && ['a', 'p'].includes(element.parent.name) ? element.parent : null;

    if (!container) {
        DomUtils.replaceElement(element, parseFragment(card));

        return;
    }

    // A card inside an <a> or <p> is invalid nesting the browser splits into stray empty links and paragraphs, so it goes
    // right after the container. The container's other content stays (no text is lost); only an emptied one is removed.
    DomUtils.append(container, parseFragment(card));
    DomUtils.removeElement(element);

    if (container.children.every((child) => child.type === 'text' && !DomUtils.textContent(child).trim()))
        DomUtils.removeElement(container);
}

/**
 * Keeps an embed from an approved host (YouTube moved to its no-cookie host) and turns any other into a card.
 *
 * @param element - The `iframe`.
 */
function reshapeEmbed(element: Element): void {
    const url = resolveUrl(element.attribs.src);
    const parsed = url ? new URL(url) : null;

    if (!parsed || !FEED_HTML_RULES.embedHosts.includes(parsed.hostname)) {
        replaceWithCard(element, 'embed', url ?? undefined);

        return;
    }

    // An untitled frame is announced as nothing but "frame": name it after the site it shows.
    element.attribs.title ||= `Embedded content from ${parsed.hostname.replace(/^www\./, '')}`;

    if (YOUTUBE_HOSTS.has(parsed.hostname))
        parsed.hostname = 'www.youtube-nocookie.com';

    // The site's policy lets these hosts in over https only: a frame asked for with http stays empty. A link's userinfo would
    // ride along to YouTube's new host.
    Object.assign(parsed, { protocol: 'https:', port: '', username: '', password: '' });
    element.attribs.src = parsed.href;
}

// A link whose whole text is a return arrow (↩ ↑ ⤴ ↵, with or without the text-style selector).
const BACK_ARROW = /^\s*[\u21a9\u2191\u2934\u21b5]\ufe0e?\s*$/u;

/**
 * Decodes a link's fragment ("fn%C3%A9" → "fné"), keeping it as it is when it isn't valid percent-encoding.
 *
 * @param fragment - The fragment, without "#".
 * @returns The decoded fragment.
 */
function decodeFragment(fragment: string): string {
    try {
        return decodeURIComponent(fragment);
    } catch {
        return fragment;
    }
}

/**
 * Turns an in-page link whose target isn't in the article into its text: a preview can keep a footnote's reference and
 * cut its note, and a link to nowhere does nothing but add a tab stop.
 *
 * @param document - The parsed article, changed in place, its ids already prefixed.
 */
function unwrapDeadFragments(document: ReturnType<typeof parseDocument>): void {
    const ids = new Set(DomUtils.findAll((element) => element.attribs.id !== undefined, document.children).map((element) => element.attribs.id));

    for (const link of DomUtils.getElementsByTagName('a', document)) {
        if (!isFragment(link.attribs.href) || ids.has(link.attribs.href.slice(1)))
            continue;

        for (const child of [...link.children])
            DomUtils.prepend(link, child);

        DomUtils.removeElement(link);
    }
}

/**
 * Gives every link a name. A link of only images without alt is named by its first: the image's title, else "Image on
 * {site}" from the link (images beside a link's text stay decorative). A link with no text and no image at all (empty,
 * or an icon the sanitizer removed) would be a nameless, invisible tab stop, so it goes; an anchor without an href is a
 * footnote target, not a link, and stays.
 *
 * @param document - The parsed article, changed in place.
 */
function nameImageLinks(document: ReturnType<typeof parseDocument>): void {
    for (const link of DomUtils.getElementsByTagName('a', document)) {
        if (link.attribs.href === undefined || DomUtils.textContent(link).trim() !== '')
            continue;

        const images = DomUtils.getElementsByTagName('img', link);
        const [first] = images;

        if (!first) {
            DomUtils.removeElement(link);
            continue;
        }

        if (images.some((img) => img.attribs.alt))
            continue;

        const host = URL.parse(resolveUrl(link.attribs.href) ?? '')?.hostname.replace(/^www\./, '');
        const name = first.attribs.title || (host ? `Image on ${host}` : '');

        if (name)
            first.attribs.alt = name;
    }
}

/**
 * Gives an image its page's alt text when its feed gave none. Runs before {@link wrapInPicture} swaps the address for
 * our proxy's: the alt is found by the feed's own address.
 *
 * @param img - The feed's image, changed in place.
 * @param imageAlts - The page's alt text by picture key ({@link imageKey}).
 */
function describeFromPage(img: Element, imageAlts: ReaderOptions['imageAlts']): void {
    const key = img.attribs.alt === undefined && img.attribs.src ? imageKey(img.attribs.src) : null;

    // hasOwn: a picture named "constructor" must not read Object.prototype.
    if (key && imageAlts && Object.hasOwn(imageAlts, key))
        img.attribs.alt = imageAlts[key]!;
}

/**
 * Gives every image still without alt (none from its feed or its page, not a link's only content) one. Without alt a
 * screen reader reads its address aloud (here, our signed proxy's), and alt="" would hide a picture that may carry the
 * article's content, so it says what it is: {@link UNDESCRIBED_IMAGE_ALT}. One inside a link, or in a figure whose
 * caption has text, gets alt="": the link or the caption already says what it is.
 *
 * @param document - The parsed article, changed in place.
 */
function nameUndescribedImages(document: ReturnType<typeof parseDocument>): void {
    // Linear on purpose: a hostile feed sends thousands of images in one figure, and walking it per image stalled the server.
    // Figures a caption with text explains, found once: walk up from each caption, stopping at a node already walked.
    const captioned = new Set<Element>();
    const walked = new Set<Element>();

    for (const caption of DomUtils.getElementsByTagName('figcaption', document)) {
        if (DomUtils.textContent(caption).trim() === '')
            continue;

        for (let node = caption.parent; node && 'name' in node && !walked.has(node); node = node.parent) {
            walked.add(node);

            if (node.name === 'figure')
                captioned.add(node);
        }
    }

    // Whether an element is, or sits inside, a link or a captioned figure; remembered per element.
    const explained = new Map<Element, boolean>();

    for (const img of DomUtils.getElementsByTagName('img', document)) {
        if (img.attribs.alt !== undefined)
            continue;

        const path: Element[] = [];
        let isExplained = false;

        for (let node = img.parent; node && 'name' in node; node = node.parent) {
            const known = explained.get(node);

            if (known !== undefined) {
                isExplained = known;
                break;
            }

            path.push(node);
        }

        for (const node of path.reverse()) {
            isExplained ||= node.name === 'a' || captioned.has(node);
            explained.set(node, isExplained);
        }

        img.attribs.alt = isExplained ? '' : UNDESCRIBED_IMAGE_ALT;
    }
}

/**
 * Replaces a feed's `<picture>` with its `<img>`, which then gets our own picture.
 *
 * @param element - The `picture`.
 */
function unwrapPicture(element: Element): void {
    const [img] = DomUtils.getElementsByTagName('img', element);

    if (img)
        DomUtils.prepend(element, img);

    DomUtils.removeElement(element);
}

/**
 * Gives an image without a size the one we have seen, so the text under it doesn't jump when it loads.
 *
 * @param img - The feed's image, changed in place.
 * @param imageSizes - The sizes we know, by address.
 */
function keepRoomFor(img: Element, imageSizes: ReaderOptions['imageSizes']): void {
    const size = imageSizes?.get(resolveUrl(img.attribs.src) ?? '');

    // Either one alone is the feed's own choice of how large to show it.
    if (!size || img.attribs.width !== undefined || img.attribs.height !== undefined)
        return;

    img.attribs.width = String(size.width);
    img.attribs.height = String(size.height);
}

/**
 * Wraps an image in a `<picture>` whose reduced-motion source is a still frame; both links go through the proxy.
 * An image without a usable source is removed.
 *
 * @param img - The `img`.
 */
function wrapInPicture(img: Element): void {
    const full = proxiedLink('full', img.attribs.src ?? null);
    const still = proxiedLink('still', img.attribs.src ?? null);

    if (!full || !still) {
        DomUtils.removeElement(img);

        return;
    }

    const picture = parseFragment(`<picture><source media="(prefers-reduced-motion: reduce)" srcset="${encode(still)}"></picture>`);

    img.attribs.src = full;
    DomUtils.prepend(img, picture);
    DomUtils.appendChild(picture, img);
}

/**
 * Parses markup we built into one element.
 *
 * @param html - One element's HTML, every value already encoded.
 * @returns The element.
 */
function parseFragment(html: string): Element {
    return parseDocument(html).children[0] as Element;
}

/**
 * Signs a link's kind and source.
 *
 * @param kind - The link kind.
 * @param sourceUrl - The image's absolute address.
 * @returns The first 22 base64url characters of the versioned HMAC.
 */
function sign(kind: ProxiedKind, sourceUrl: string): string {
    return createHmac('sha256', KEY).update(`v1\n${kind}\n${sourceUrl}`).digest('base64url').slice(0, SIGNATURE_LENGTH);
}
