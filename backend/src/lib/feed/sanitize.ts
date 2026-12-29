import { DomUtils, parseDocument } from 'htmlparser2';
import sanitize from 'sanitize-html';
import { decode } from 'html-entities';
import { parseSrcset, stringifySrcset } from 'srcset';
import { CLUTTER_MAX_TEXT, FOOTER_SENTENCE, hasClutterClass, NOTE_WORDS, SUMMARY_NOTICES } from './boilerplate';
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

// excerpt() keeps whole sentences only when they add up to at least this many characters; less reads as a stub.
const MIN_SENTENCE_EXCERPT = 120;

// Tails feeds append to their own excerpts (WordPress, Medium, Ghost…), applied in order and anchored to the end. Each
// starts the text or follows a sentence's end, so "help you read more" or "I wrote the post" stay whole.
const BOILERPLATE_TAILS = [
    FOOTER_SENTENCE,
    // CSS-Tricks' sign-off.
    /(?:^|(?<=[.!?…»\]] ))[^.!?]{1,200} originally (?:handwritten and )?published (?:with love )?on .{1,100}?\. You should really get the newsletter as well\.$/,
    // A blog's tag list (Simon Willison).
    /(?<=[.!?…»"”)] )Tags: [^.!?]{1,200}$/,
    // 9to5Mac's and Martin Fowler's link to the rest.
    /(?<=[.!?…»"”)] )more ?(?:…|\.\.\.)$/,
    // Medium's link line, which follows a subtitle with no full stop.
    / ?Continue reading on .{1,100}? »$/,
    /(?:^|(?<=[.!?…»\]] ))(?:Continue reading|Read more|Read the (?:full|rest of the) (?:story|article|post))\b(?:[^.!?]|\.(?=\w)){0,60}$/i,
];

// WordPress's "[…]" at the end: after a whole sentence it only marks the excerpt; mid-sentence it is where the feed cut.
const BRACKETED_CUT = /\[(?:…|\.\.\.)\]$/;
// What a finished sentence ends with, in any script: a full stop or its kin ("。", "!"), or a closing bracket or quote
// that doesn't follow a comma ("his life, “Timberlake,”" was cut mid-sentence).
const SENTENCE_END = /(?:\p{Sentence_Terminal}|(?<![,;:])[\p{Pe}\p{Pf}"'])$/u;

// Metadata some feeds put before the summary, matched at the very start.
const BOILERPLATE_LEADS = [
    // Nature: "Nature, Published online: 15 December 2026; doi:10.1038/…".
    /^[^;]{1,60}, Published online: [^;]{1,40}; doi:\S+\s*/,
    ...SUMMARY_NOTICES,
    // A news desk's label, in capitals only ("EXCLUSIVE:", "UPDATE:", "UPDATED, 1:05 PM:"), so "Exclusive deals…" stays.
    /^(?:EXCLUSIVE|BREAKING|UPDATED?(?:,? (?:[\w ]{0,20}\d{1,2}:\d{2}[\w .]{0,10}|[^:\d]{1,30}))?|WATCH|LISTEN)\s*:\s*/,
    // A byline sentence: "by" and two to four capitalised words ("by Maria Popova."), so "By the sea." stays.
    /^[Bb]y \p{Lu}[\p{L}'’-]{1,30}(?: \p{Lu}[\p{L}.'’-]{1,30}){1,3}\.\s+/u,
];

// The feed's own cut, "…" or "...", at the very end. A real "Wait for it..." reads the same and is treated as cut too.
const SOURCE_CUT = /(?:…|\.\.\.)$/;

// The runtime's sentence rules know "e.g. the" is not a sentence end, so we don't hand-roll them.
const SENTENCES = new Intl.Segmenter('en', { granularity: 'sentence' });

// Titles and initials the segmenter still ends a sentence after ("state Gov. Josh Green", "J.K. Rowling", "U.S.").
const ABBREVIATION_END =
    /(?:^|[\s(“".])(?:[A-Z]|Gov|Sen|Rep|Rev|Dr|Mr|Mrs|Ms|St|Mt|Jr|Sr|Gen|Lt|Col|Capt|Sgt|Prof|No|Vol|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.\s*$/;

// Paragraph ends, marked so htmlToText can tell a paragraph break from a space; never in feed text after decoding.
const BLOCK_END = '\u2029';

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
        transformTags: tagTransforms(baseUrl),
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

    // Line breaks and table cells become spaces; a paragraph that ends without punctuation gets a full stop below, so
    // "<p>A standfirst</p><p>The story</p>" reads as two sentences, not "A standfirst The story".
    const spaced = html
        .replace(/<(?:br|hr)\b[^<>]*>|<\/(?:tr|td|th)>/gi, '$& ')
        .replace(/<\/(?:p|div|li|h[1-6]|blockquote|dd|dt|pre|figure)>/gi, `$&${BLOCK_END}`);

    const stripped = sanitize(spaced, {
        allowedTags: [],
        allowedAttributes: {},
        // Captions are dropped too: in a title or summary they'd read as part of the sentence.
        nonTextTags: [...NON_TEXT_TAGS, 'figcaption'],
    });

    // Decode twice to fix double-encoded entities like "&amp;amp;" that some feeds emit.
    const decoded = decode(decode(stripped));
    const text = decoded
        // Zero-width spaces and joiners (the Guardian's) would sit inside words and break matching.
        .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
        .replace(/([^\s.!?…:;,"'”’)\]])[^\S\u2029]*\u2029(?=\s*[^\s\u2029])/g, '$1. ')
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,;:!?)])/g, '$1')
        .trim();

    return max ? truncate(text, max) : text;
}

type DomNode = ReturnType<typeof parseDocument>['children'][number];
type DomElement = ReturnType<typeof DomUtils.getElementsByTagName>[number];

// Containers that only wrap the item's blocks, and the block elements a summary is read from.
const WRAPPERS = new Set(['div', 'article', 'section']);
const BLOCKS = new Set(['p', 'div', 'ul', 'ol', 'blockquote', 'figure', 'table', 'pre', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dl', 'hr']);

// Real articles nest a few dozen levels at most; past this the HTML is hostile or broken, and the passes that look at
// every element's text (each costing its subtree) would take seconds, so they fall back to plain text.
export const MAX_NESTING = 40;

// A paragraph or list item with more text than this isn't a navigation line, so its links aren't checked.
export const LINK_LINE_MAX_TEXT = 300;

// A first block of at most this many words with no closing punctuation is a kicker ("Dual functionality"), not a sentence.
const KICKER_MAX_WORDS = 6;

// A first paragraph at least this long is a standfirst that summarises on its own; what follows is the story.
const STANDFIRST_MIN = 80;

// An opening paragraph with at least this share of its text in italics is set as a note (a few roman words are a name).
const NOTE_ITALIC_SHARE = 0.7;

/**
 * The text to summarise from an item's HTML: like {@link htmlToText}, but from the first real paragraph. Headings,
 * paragraphs and list items that are only links (navigation like "Latest table | Top scorers") are left out, a short
 * kicker before the opening is skipped, and a long first paragraph (a standfirst) stands alone.
 *
 * @param html - The description or content HTML.
 * @returns The text, or '' when there was none.
 * @example
 * htmlToSummaryText('<p>Dual functionality</p><p>After the update, players found more.</p>') // → 'After the update, players found more.'
 */
export function htmlToSummaryText(html: string | null | undefined): string {
    if (!html)
        return '';

    const document = parseDocument(html);

    if (isNestedDeeperThan(document, MAX_NESTING))
        return htmlToText(html);

    // A wrapper (one <div> around everything) isn't a block of its own: its children are.
    const only = document.children.filter((node) => isElement(node) || DomUtils.textContent(node).trim());
    const container = only.length === 1 && isElement(only[0]!) && WRAPPERS.has(only[0].name) ? only[0] : document;
    const textOf = (node: DomNode) => htmlToText(DomUtils.getOuterHTML(node));

    dropNonSummaryNodes(container);

    let blocks = container.children.filter((node) => DomUtils.textContent(node).trim());

    // Only paragraphs can be a kicker or a standfirst: text with inline tags at the top ("the <path> element") is one paragraph.
    if (!blocks.every((node) => isElement(node) && BLOCKS.has(node.name)))
        return htmlToText(DomUtils.getOuterHTML(container));

    const isParagraph = (node: DomNode | undefined) => node !== undefined && isElement(node) && (node.name === 'p' || node.name === 'div');

    // Notes go from the first block with summary text, past a captioned picture; the last block always stays.
    // One pass: rescanning from the top after each note is quadratic on a hostile feed.
    const notes = new Set<DomNode>();

    for (const node of blocks.slice(0, -1)) {
        if (!textOf(node))
            continue;

        if (!isEditorsNote(node))
            break;

        notes.add(node);
    }

    blocks = blocks.filter((node) => !notes.has(node));

    const first = isParagraph(blocks[0]) ? textOf(blocks[0]!) : '';

    if (blocks.length > 1 && first && first.split(' ').length <= KICKER_MAX_WORDS && !/[.!?…:;"”’)\]]$/.test(first))
        blocks = blocks.slice(1);

    // Cut to the standfirst, it ends a sentence: without a full stop, a long one would read as cut by the feed.
    if (blocks.length > 1 && isParagraph(blocks[0]) && textOf(blocks[0]!).length >= STANDFIRST_MIN)
        // A colon introduces what follows (a quote, a list), which the summary leaves out: the sentence is cut there.
        return textOf(blocks[0]!)
            .replace(/:$/, '…')
            .replace(/([^.!?…"”’)\]])$/, '$1.');

    return htmlToText(blocks.map((node) => DomUtils.getOuterHTML(node)).join(''));
}

/**
 * The editor's note that opens the HTML, as text: '' when it opens with none ({@link isEditorsNote}).
 *
 * @remarks WordPress's description is the content's opening as plain text: it carries such a note without the italics
 * that mark it, so the summary checks the content for one.
 * @param html - The item's content.
 * @returns The note's text, or ''.
 */
export function openingNote(html: string | null | undefined): string {
    const document = html ? parseDocument(html) : undefined;

    // Serializing deeper HTML overflows the stack: such content has no note.
    if (!document || isNestedDeeperThan(document, MAX_NESTING))
        return '';

    // A picture's caption isn't summary text: the note can follow one (The Verge).
    const first = document.children.find((node) => htmlToText(DomUtils.getOuterHTML(node)));

    return first && isEditorsNote(first) ? htmlToText(DomUtils.getOuterHTML(first)) : '';
}

/**
 * Whether a block is an editor's note (a newsletter intro, a disclaimer): a paragraph set in italics, bar a name in
 * roman type, with a note word. Italics alone would also catch a standfirst.
 *
 * @param node - A top-level block.
 * @returns True for a note.
 */
function isEditorsNote(node: DomNode): boolean {
    const nonSpace = (text: string) => text.replace(/\s/g, '').length;
    // An <em> or <i> counts whole, whatever is inside it.
    const italicLength = (child: DomNode): number =>
        !isElement(child) ? 0 : child.name === 'em' || child.name === 'i' ? nonSpace(DomUtils.textContent(child)) : child.children.reduce((sum, next) => sum + italicLength(next), 0);
    const text = DomUtils.textContent(node);

    return isElement(node) && (node.name === 'p' || node.name === 'div') && italicLength(node) >= NOTE_ITALIC_SHARE * nonSpace(text) && NOTE_WORDS.test(text);
}

/**
 * Removes what a summary never reads from: section headings after the opening (one before it is a subtitle and
 * stays), and paragraphs, list items and top-level links that are only links.
 *
 * @param container - The item's top-level parent (the document, or the one wrapper around everything), changed in place.
 */
function dropNonSummaryNodes(container: ReturnType<typeof parseDocument> | DomElement): void {
    const textOf = (node: DomNode) => htmlToText(DomUtils.getOuterHTML(node));
    let seenText = false;

    for (const node of [...container.children]) {
        // Headings after the opening are section titles ("Token Pass"); one before it is a subtitle (Medium) and stays.
        if (isElement(node) && /^h[1-6]$/.test(node.name) && seenText)
            DomUtils.removeElement(node);
        else if (isElement(node) && !/^h[1-6]$/.test(node.name) && textOf(node))
            seenText = true;
    }

    // Paragraphs and list items that are only links (navigation), and a top-level link among blocks ("Continue
    // reading…"); among loose text a top-level link is part of a sentence.
    const looseText = container.children.some((node) => !isElement(node) && DomUtils.textContent(node).trim());
    const topLinks = looseText ? [] : container.children.filter(isElement);

    for (const element of [...topLinks, ...DomUtils.getElementsByTagName((name) => name === 'p' || name === 'li', container)]) {
        if (DomUtils.textContent(element).length <= LINK_LINE_MAX_TEXT && isOnlyLinkText(DomUtils.getOuterHTML(element)))
            DomUtils.removeElement(element);
    }
}

/**
 * Whether a parsed document nests elements deeper than `limit`, found in one walk that stops as soon as it is.
 *
 * @param root - The parsed document or element.
 * @param limit - The deepest nesting allowed.
 * @returns True when some element is nested deeper.
 */
export function isNestedDeeperThan(root: DomNode | ReturnType<typeof parseDocument>, limit: number): boolean {
    const stack: Array<[DomNode | ReturnType<typeof parseDocument>, number]> = [[root, 0]];

    for (let entry = stack.pop(); entry; entry = stack.pop()) {
        const [node, depth] = entry;

        if (depth > limit)
            return true;

        for (const child of 'children' in node ? node.children : [])
            stack.push([child, depth + 1]);
    }

    return false;
}

/**
 * Whether a parsed node is an element (htmlparser2's DomUtils has no guard for it).
 *
 * @param node - A node of a parsed document.
 * @returns True for an element, false for text, comments and the like.
 */
function isElement(node: DomNode): node is DomElement {
    return 'name' in node;
}

/**
 * Whether all of an HTML fragment's text sits inside links, like Hacker News's `<a href="…">Comments</a>`, or is
 * hnrss.org's link labels and counts: not a summary.
 *
 * @param html - The HTML.
 * @returns True when it has text and none of it is outside an `<a>`.
 */
export function isOnlyLinkText(html: string | null | undefined): boolean {
    const outsideLinks = sanitize(html ?? '', { allowedTags: [], allowedAttributes: {}, nonTextTags: [...NON_TEXT_TAGS, 'a'] });

    // hnrss.org writes its links between labels: "Article URL: … Comments URL: … Points: 12 # Comments: 3".
    const labels = /\b(?:Article|Comments) URL:|\bPoints: \d+|# Comments: \d+/g;

    return htmlToText(html) !== '' && decode(outsideLinks).replace(labels, '').trim() === '';
}

/**
 * Shortens a summary to whole sentences: drops the feed's own "[…]", "Continue reading" and "The post … appeared
 * first on …" tails, then keeps the whole sentences that fit in `max`.
 *
 * @remarks When the whole sentences that fit are under 120 characters ("Hi." before a long one), it cuts at a word
 * with {@link truncate} instead. A feed that cut its own text ("…" or "...") loses the broken last sentence.
 * @param text - Plain text, from {@link htmlToText}.
 * @param max - The most characters to keep.
 * @returns The excerpt, or '' when there was none.
 * @example
 * excerpt('A real summary. The post Hello appeared first on Blog.', 300) // → 'A real summary.'
 */
export function excerpt(text: string, max: number): string {
    // Trimmed before every match: a pattern ending in $ tried at each of many trailing spaces would be slow.
    let trimmed = text.trimEnd();

    // "[…]" can come after a tail ("Read more […]") or before one ("… […] The post … appeared first on …"), so it and
    // the tails come off twice; whether it was a cut is decided on what's left.
    let bracketed = false;

    for (let pass = 0; pass < 2; pass++) {
        bracketed ||= BRACKETED_CUT.test(trimmed);
        trimmed = trimmed.replace(BRACKETED_CUT, '').trimEnd();

        for (const tail of BOILERPLATE_TAILS)
            trimmed = trimmed.replace(tail, '').trimEnd();
    }

    if (bracketed && trimmed && !SENTENCE_END.test(trimmed))
        trimmed = `${trimmed}…`;

    trimmed = withoutLeads(trimmed);

    const cutBySource = SOURCE_CUT.test(trimmed);
    const body = trimmed.replace(SOURCE_CUT, '').trim();

    if (!cutBySource && body.length <= max)
        return body;

    // Only the start can fit, so a whole article isn't segmented; two more characters show where the last sentence ends.
    const sentences: string[] = [];

    for (const { segment } of SENTENCES.segment(body.slice(0, max + 2))) {
        const last = sentences.length - 1;

        if (last >= 0 && ABBREVIATION_END.test(sentences[last] ?? ''))
            sentences[last] += segment;
        else
            sentences.push(segment);
    }

    // The source's last sentence is broken off; only the sentences before it are whole.
    if (cutBySource)
        sentences.pop();

    let whole = '';

    for (const sentence of sentences) {
        if ((whole + sentence).trimEnd().length > max)
            break;

        whole += sentence;
    }

    if (whole.trim().length >= MIN_SENTENCE_EXCERPT)
        return whole.trim();

    return cutBySource && body.length < max ? `${body}…` : truncate(body, max);
}

/**
 * The text without the metadata and labels feeds put before a summary (Nature's date line, "EXCLUSIVE:", a byline).
 *
 * @remarks The item's summary drops these before it looks for a copy of the title, which may follow them.
 * @param text - Plain text.
 * @returns The text from where the summary starts.
 */
export function withoutLeads(text: string): string {
    let rest = text;

    for (const lead of BOILERPLATE_LEADS)
        rest = rest.replace(lead, '');

    return rest;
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
