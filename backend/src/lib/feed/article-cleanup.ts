// Takes what a feed adds around an article out of its body, at read time: sign-offs, cross-post notes, "read more" links.

import { DomUtils, parseDocument } from 'htmlparser2';
import { BYLINE_LINE, CLUTTER_LINE, DATELINE_LINE, FOOTER_BLOCKS, FOOTER_SENTENCE, isReadMoreLabel } from './boilerplate';
import { fingerprint } from './repeats';
import { isFragment } from './sanitize';
import { htmlToText, isNestedDeeperThan, MAX_NESTING } from './text';

type Document = ReturnType<typeof parseDocument>;

/** What {@link cleanArticle} knows about the article beyond its HTML. */
export interface CleanArticleOptions {
    /** The article's own page: a heading linking to a part of it is a self-link. */
    articleUrl?: string | null;
    /** Fingerprints of blocks its feed repeats in most articles ({@link findRepeatedBlocks}), stored with the feed. */
    repeatedBlocks?: ReadonlySet<string>;
    /** The item's author, which the reader shows above the article: a byline naming them repeats it. */
    author?: string | null;
}
type DomNode = Document['children'][number];

// The end of an article loses at most this many blocks, and its start this many: past that it's probably the article.
const TRAILING_MAX = 4;
const LEADING_MAX = 2;

// A feed's repeated blocks are looked for among each article's first and last blocks, and count as repeated when at
// least this many articles have them, and this share of the articles with content. At most this many are kept per feed.
const REPEAT_HEAD = 3;
const REPEAT_TAIL = 6;
const REPEATED_MIN_ARTICLES = 3;
const REPEATED_MIN_SHARE = 0.5;
const REPEATED_MAX = 20;
// An article whose repeated blocks are more than this share of its text keeps them: stripping would leave too little.
const REPEATED_MAX_TEXT_SHARE = 0.5;

// Blocks that can be a clutter line (never a span or list item: "tap Share" is a sentence, "Share" a step), and
// paragraphs a pull quote repeats at least this long.
const CLUTTER_HOSTS = new Set(['p', 'div', 'figcaption', 'aside', 'section']);
const REPEAT_MIN_TEXT = 20;

// A block is a link list when it has at least this many links and they are at least this share of its text.
const LINK_BLOCK_MIN_LINKS = 2;
const LINK_BLOCK_MIN_SHARE = 0.7;
const LABELLED_LIST_MIN_LINES = 3;
const PARAGRAPH_LINKS_MIN = 3;
// A link-dense edge block has three or more links. A paragraph is the author's sentence, so it counts only when it is
// one short label and separators ("Subscribe here: Apple Podcasts | Spotify"): words between links ("by", "via") keep
// it. A list or container (a site's nav) counts when under 80 characters of it, at most 40%, sit outside its links.
// The runs at both edges go only while together they are at most 30% of the article.
const DENSE_MIN_LINKS = 3;
const DENSE_LABEL = /^[^:]{0,40}:/;
const DENSE_SEPARATORS = /^[\s|·•,/–—()-]*$/;
const DENSE_MAX_OWN_TEXT = 80;
const DENSE_MAX_OWN_SHARE = 0.4;
const DENSE_MAX_ARTICLE_SHARE = 0.3;

// A related heading over at least this many paragraphs that are each one link is a related-links list; one link under
// it is a "Read next" line.
const RELATED_RUN_MIN = 2;

// What a site's own line says above its links ("Follow us for more stories like this:"), where an author's introduces them
// ("Get it for your system:").
const INVITES = /\b(?:follow|subscribe|sign up|join us|share this|stay (?:up|in|connected)|keep up|newsletter|related|recommended|might also|may also|more (?:from|stories|news|articles|posts|reading|on)|(?:read|see|check out) (?:more|next|also|our|these))\b/i;

// A line of at most this many words with no closing punctuation reads as a heading.
const HEADING_MAX_WORDS = 6;

// The heading of a related-links list ("Related Content:", "More from The Verge").
const RELATED_HEADING =
    /^(?:related(?: content| reading| stories| articles)?|more from .{1,40}|read next|you might also like|keep exploring|discover more)\s*:?$/i;

// A line that only points to another article: "Read: <a>…</a>", "Related: <a>…</a>".
const LINK_LINE_LABEL = /^(?:Related|Read|See also|More)\s*:\s*/i;

const WRAPPERS = new Set(['div', 'article', 'section']);

// A closing note that links to the article and to the site's home is a sign-off up to this long ("Title originally
// published with love on CSS-Tricks. Get the newsletter."); longer, it's the author's closing paragraph.
const SIGN_OFF_MAX = 300;

// A cross-post note glued to the end of the text, before a link to the site: "…This article was originally published on
// <a>Mongabay</a>". It starts the text, follows a sentence's end or is stuck to the last word ("Associated PressThis
// article…"), so "the study was published in" stays.
const GLUED_SIGN_OFF = /(?<=^|[.!?…»”"]\s*|\p{L})(?:This|The) (?:article|story|post) (?:was )?(?:originally )?(?:published|appeared|featured) (?:on|in|at|by)\s*$/u;
const SITE_NAME_MAX = 60;

// A closing line of a label and then only links and numbers ("Related Forum: <a>iPad</a>", "Article URL: <a>…</a>",
// "Metascore: 72 | <a>Read our review</a>"), and a closing count of a post's votes or comments ("Points: 873").
const LABEL_LINE = /^[\p{L}'’# -]{1,30}:[\s|·•,\d%.]*$/u;
const LABEL_LINE_MAX = 120;
// Only a run of such lines is the feed's: one closing "Sources: <a>…</a>" line is the author's. At most this many go.
const LABEL_RUN_MIN = 2;
const LABEL_RUN_MAX = 6;
const COUNT_LINE = /^#?\s*(?:points?|comments?|votes?|upvotes?|score)\s*:\s*[\d,]+$/i;

// A link to a post on X/Twitter or Reddit, which their embed scripts would have turned into a card.
const SOCIAL_POST = /^https:\/\/(?:(?:www\.)?(?:twitter|x)\.com\/[^/]{1,50}\/status\/\d{1,25}|(?:www\.|old\.)?reddit\.com\/r\/[^/]{1,50}\/comments\/)/;
const MEDIA = new Set(['img', 'picture', 'figure', 'iframe', 'video', 'audio']);
const LINE_BLOCKS = new Set(['p', 'li', 'div', 'ul', 'ol', 'dt', 'dd', 'blockquote', 'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const EDGE_BLOCKS = new Set([...LINE_BLOCKS, 'section', 'aside', 'article', 'table', 'pre']);

/**
 * Removes what a feed adds around an article: at the end, its sign-off ("The post … appeared first on …", "originally
 * published on", tag lists, comment and "read more" links) and related-link lists; at the start, a link list; and
 * anywhere, a "Read:" line that is only a link, a clutter line ("Advertisement", "Share"), a paragraph repeated right
 * after itself (a pull quote), a heading's link to its own section, and blocks its feed repeats in most articles. The edges stop at the first block that is the
 * article's own, and never remove its last block or a block with an image.
 *
 * @param document - The parsed article, changed in place.
 * @param options - The article's own page, and its feed's repeated blocks.
 */
export function cleanArticle(document: Document, options: CleanArticleOptions = {}): void {
    // Hostile nesting would make the per-element passes take seconds on every read: such an article is shown as stored.
    if (isNestedDeeperThan(document, MAX_NESTING))
        return;

    if (options.repeatedBlocks?.size)
        dropRepeatedBlocks(document, options.repeatedBlocks);

    cleanThroughout(document, options.articleUrl ?? null);
    dropGluedSignOff(document);

    const blocks = topBlocks(document).filter((node) => DomUtils.textContent(node).trim() || hasMedia(node));
    // The last block always stays, so an article is never emptied.
    // A block with an image is the article's own, unless it is a link list (related stories with thumbnails).
    const removable = (block: DomNode | undefined): block is DomNode => blocks.length > 1 && block !== undefined && (!hasMedia(block) || isLinkBlock(block));
    const remove = (block: DomNode) => {
        // A rule right above a closing block separates it from the article: it goes with it.
        const rule = DomUtils.prevElementSibling(block);

        if (rule?.name === 'hr')
            DomUtils.removeElement(rule);

        DomUtils.removeElement(block);
        blocks.splice(blocks.indexOf(block), 1);
    };
    const articleUrl = options.articleUrl ?? null;

    dropRelatedRuns(blocks);

    for (let removed = 0; removed < TRAILING_MAX; removed++) {
        const last = blocks.at(-1);

        if (!removable(last) || !isTrailingClutter(last, blocks, articleUrl))
            break;

        remove(last);
    }

    // Under its sign-off, a feed's closing run of label lines ("Tag: …", "Related Forum: …", "Points: 873").
    for (const line of closingLabelLines(blocks)) {
        if (removable(line))
            remove(line);
    }

    for (let removed = 0; removed < LEADING_MAX; removed++) {
        const first = blocks[0];
        const next = blocks[1];

        // Only a list: an opening paragraph full of links is the article citing its source.
        if (!removable(first) || !(isLinkList(first) || (isRelatedHeading(first) && next && isLinkList(next))))
            break;

        remove(first);
    }

    dropLeadingByline(blocks, removable, remove, options.author);

    dropLinkDenseEdges(blocks, removable);
}

/**
 * Removes a related heading ("Related Content:") and the paragraphs right under it that are each one link, wherever it
 * sits: an author bio may follow. Under any other heading ("Sources:") such paragraphs are the author's own list, and
 * runs that are together a large part of the article stay (a roundup with a related list per section).
 *
 * @remarks shortcut: a bare "<p>Related:</p>" a feed repeats is removed first by dropRepeatedBlocks, leaving its run;
 * Open Culture's "<strong>" heading is a section heading the repeat finder skips. Upgrade if a feed shows the bare shape.
 * @param blocks - The article's top-level blocks with text or media, in order; the removed ones are taken out.
 */
function dropRelatedRuns(blocks: DomNode[]): void {
    const total = blocks.reduce((sum, block) => sum + textLength(block), 0);
    const doomed: DomNode[] = [];

    for (let index = 0; index < blocks.length; index++) {
        if (!isRelatedHeading(blocks[index]!))
            continue;

        let end = index + 1;

        while (end < blocks.length && isOneLinkLine(blocks[end]!))
            end++;

        if (end - index - 1 >= RELATED_RUN_MIN)
            doomed.push(...blocks.slice(index, end));

        index = end - 1;
    }

    if (doomed.length === 0 || doomed.reduce((sum, block) => sum + textLength(block), 0) > total * DENSE_MAX_ARTICLE_SHARE)
        return;

    // One pass per parent: removing blocks one at a time costs a search of their siblings each, seconds for a hostile feed.
    const gone = new Set(doomed);

    for (const parent of new Set(doomed.map((block) => block.parent))) {
        if (!parent)
            continue;

        parent.children = parent.children.filter((child) => !gone.has(child));
        parent.children.forEach((child, index, children) => {
            child.prev = children[index - 1] ?? null;
            child.next = children[index + 1] ?? null;
        });
    }

    let kept = 0;

    for (const block of blocks) {
        if (!gone.has(block))
            blocks[kept++] = block;
    }

    blocks.length = kept;
}

/**
 * Whether a block is a paragraph that is only one link ("<p><a>Title</a></p>", the link's text maybe in <em>).
 *
 * @param block - A top-level block.
 * @returns True for such a paragraph.
 */
function isOneLinkLine(block: DomNode): boolean {
    const links = 'name' in block && block.name === 'p' && !hasMedia(block) ? DomUtils.getElementsByTagName('a', block) : [];
    const text = DomUtils.textContent(block).trim();

    return links.length === 1 && text !== '' && DomUtils.textContent(links[0]!).trim() === text;
}

/**
 * A block's text length, without the spaces around it.
 *
 * @param block - A top-level block.
 * @returns The length.
 */
function textLength(block: DomNode): number {
    return DomUtils.textContent(block).trim().length;
}

/**
 * Removes the link-dense blocks at an article's start and end that the rules above leave: a nav row, "Subscribe here:
 * …", "Follow us: …". Each edge is a run from the outside in, stopping at the first block that isn't one, at most
 * TRAILING_MAX (end) and LEADING_MAX (start); a block under its own title is the article's ("Further reading"), and
 * runs that together are a large part of the article (a link roundup) stay.
 *
 * @param blocks - The article's top-level blocks with text or media, in order.
 * @param removable - Whether a block may go at all: never the last one left, nor one with media unless it's a link list.
 */
function dropLinkDenseEdges(blocks: DomNode[], removable: (block: DomNode | undefined) => block is DomNode): void {
    const total = blocks.reduce((sum, block) => sum + textLength(block), 0);
    const end: DomNode[] = [];
    const start: DomNode[] = [];

    for (let index = blocks.length - 1; end.length < TRAILING_MAX && index > 0; index--) {
        const block = blocks[index]!;
        const before = blocks[index - 1];
        // A short line reads as a heading, but another row of links is no heading.
        const isTitled = before !== undefined && isTitle(before) && !isLinkDense(before);

        if (!removable(block) || isTitled || !isLinkDense(block))
            break;

        end.push(block);
    }

    for (let index = 0; start.length < LEADING_MAX && index < blocks.length - end.length - 1; index++) {
        if (!removable(blocks[index]) || !isLinkDense(blocks[index]!))
            break;

        start.push(blocks[index]!);
    }

    const runs = [...start, ...end];

    if (runs.reduce((sum, block) => sum + textLength(block), 0) <= total * DENSE_MAX_ARTICLE_SHARE)
        for (const block of runs)
            DomUtils.removeElement(block);
}

/**
 * Whether a block is mostly links: a paragraph of one short label and links ("Follow us: X · Discord · Newsletter"),
 * or a list or container whose own text is a few labels ("Explore This Section"). A heading and a block with an image
 * (a gallery) are not.
 *
 * @param block - A top-level block.
 * @returns True for a link-dense block.
 */
function isLinkDense(block: DomNode): boolean {
    if (!('name' in block) || /^h[1-6]$/.test(block.name) || hasMedia(block) || DomUtils.getElementsByTagName('a', block).length < DENSE_MIN_LINKS)
        return false;

    const ownText = textOutsideLinks(block).replace(/\s+/g, ' ').trim();

    if (block.name === 'p')
        return DENSE_SEPARATORS.test(ownText.replace(DENSE_LABEL, ''));

    return ownText.length < DENSE_MAX_OWN_TEXT && ownText.length <= DomUtils.textContent(block).replace(/\s+/g, ' ').trim().length * DENSE_MAX_OWN_SHARE;
}

/**
 * A node's text without the text of its links.
 *
 * @param node - Any node.
 * @returns The text outside its <a> elements.
 */
function textOutsideLinks(node: DomNode): string {
    if (!('children' in node))
        return DomUtils.textContent(node);

    return 'name' in node && node.name === 'a' ? '' : node.children.map(textOutsideLinks).join('');
}

/**
 * Whether the article's last block is something a feed added: its sign-off, a related-links list or its heading, or a
 * heading with nothing under it. A link list is the article's under its own heading ("References") or a line that
 * introduces it ("Get it for your system:"), unless it holds images (a promo).
 *
 * @param last - The last block.
 * @param blocks - All the article's blocks, `last` at the end.
 * @param articleUrl - The article's own page.
 * @returns True when it can go.
 */
function isTrailingClutter(last: DomNode, blocks: DomNode[], articleUrl: string | null): boolean {
    const before = blocks.at(-2);
    const isTitled = before !== undefined && isTitle(before) && !hasMedia(last);
    const isHeadingElement = (block: DomNode) => 'name' in block && /^h[1-6]$/.test(block.name);
    const isEmptySection = isHeadingElement(last) && blocks.some((block) => !isHeadingElement(block));

    return (
        isFooter(last) ||
        isSelfSignOff(last, articleUrl) ||
        isRelatedHeading(last) ||
        isEmptySection ||
        (isLinkBlock(last) && !isTitled)
    );
}

/**
 * Drops a journal's dateline, or a byline naming the author the reader already shows above the article, on its own
 * line in the article's first two blocks of text: at the start, after a lead picture, or under the feed's standfirst
 * (Inside Climate News). A byline for another name, or with no author to show, is the only credit, so it stays; and
 * further in, "By …" credits a story the article links to (The Atlantic's newsletters).
 *
 * @param blocks - The article's blocks.
 * @param removable - Whether a block may go at all.
 * @param remove - Removes a block from the article and from `blocks`.
 * @param author - The item's author, as the reader shows it.
 */
function dropLeadingByline(
    blocks: DomNode[],
    removable: (block: DomNode | undefined) => block is DomNode,
    remove: (block: DomNode) => void,
    author: string | null | undefined,
): void {
    // Whole words only, so an author "AP" isn't found in "By Aparna Rao".
    const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()} `;
    const names = (author ?? '').split(',').map(words).filter((name) => name.trim());
    const isRepeat = (text: string) => DATELINE_LINE.test(text) || (BYLINE_LINE.test(text) && names.some((name) => words(text).includes(name)));
    const line = blocks
        .filter((block) => DomUtils.textContent(block).trim())
        .slice(0, 2)
        .find((block) => !('name' in block && /^h[1-6]$/.test(block.name)) && isRepeat(DomUtils.textContent(block).replace(/\s+/g, ' ').trim()));

    if (removable(line))
        remove(line);
}

/**
 * Whether a block is a feed's note pointing back to the article: only a link to it ("Cocoa Almonds from Minimalist
 * Baker →"), or a short note linking to it and to the site's home ("Title originally published on CSS-Tricks").
 *
 * @param block - The last block.
 * @param articleUrl - The article's own page.
 * @returns True for such a note; a sentence that links to the article stays.
 */
function isSelfSignOff(block: DomNode, articleUrl: string | null): boolean {
    const links = linksIn(block);
    const paths = links.map((link) => sitePath('attribs' in link ? link.attribs.href : undefined, articleUrl));
    const articlePath = sitePath(articleUrl ?? undefined, articleUrl);
    const toArticle = links.filter((_, index) => articlePath !== '/' && paths[index] !== null && paths[index] === articlePath);

    // A loose link right after loose text ends that text's sentence.
    const before = 'name' in block && block.name === 'a' ? block.prev : null;

    if (toArticle.length === 0 || (before && DomUtils.textContent(before).trim() !== '' && !('name' in before)))
        return false;

    const text = DomUtils.textContent(block).trim();
    const linkText = toArticle.map((link) => DomUtils.textContent(link)).join('').trim();
    const toHome = paths.includes('/');

    return linkText === text || (toHome && text.length <= SIGN_OFF_MAX);
}

/**
 * The article's closing run of label and count lines ({@link isLabelLine}), when it is at least two lines long: at most
 * six, and never its first block.
 *
 * @param blocks - The article's blocks.
 * @returns The run's blocks, last first, or none.
 */
function closingLabelLines(blocks: DomNode[]): Set<DomNode> {
    const run: DomNode[] = [];

    for (let index = blocks.length - 1; index > 0 && run.length < LABEL_RUN_MAX && isLabelLine(blocks[index]!); index--)
        run.push(blocks[index]!);

    return new Set(run.length >= LABEL_RUN_MIN ? run : []);
}

/**
 * Whether a block is a closing line of a label and links ("Tag: <a>OLED</a>"), or a count of votes or comments.
 *
 * @param block - The last block.
 * @returns True for such a line.
 */
function isLabelLine(block: DomNode): boolean {
    const text = DomUtils.textContent(block).replace(/\s+/g, ' ').trim();

    if (COUNT_LINE.test(text))
        return true;

    return linksIn(block).length > 0 && text.length <= LABEL_LINE_MAX && LABEL_LINE.test(textOutsideLinks(block).replace(/\s+/g, ' ').trim());
}

/**
 * Removes a cross-post note glued to the end of the article's text: "…This article was originally published on
 * <a>Mongabay</a>". The note as a block of its own is a footer ({@link FOOTER_BLOCKS}).
 *
 * @param document - The parsed article, changed in place.
 */
function dropGluedSignOff(document: Document): void {
    const nonBlank = (node: DomNode) => 'name' in node || DomUtils.textContent(node).trim() !== '';
    let last = topBlocks(document).filter(nonBlank).at(-1);

    // Inside a closing paragraph, its last child.
    if (last && 'children' in last && 'name' in last && last.name !== 'a')
        last = last.children.filter(nonBlank).at(-1);

    const before = last?.prev;

    if (!last || !('name' in last) || last.name !== 'a' || DomUtils.textContent(last).trim().length > SITE_NAME_MAX || !before || !('data' in before) || before.type !== 'text')
        return;

    const match = GLUED_SIGN_OFF.exec(before.data);
    const kept = match ? before.data.slice(0, match.index).trimEnd() : '';

    // The note alone is a footer block, never the whole article.
    if (!kept)
        return;

    before.data = kept;
    DomUtils.removeElement(last);
}

/**
 * A block's links, the block itself when it is one.
 *
 * @param block - A top-level block.
 * @returns Its <a> elements.
 */
function linksIn(block: DomNode): DomNode[] {
    if (!('name' in block))
        return [];

    return block.name === 'a' ? [block] : DomUtils.getElementsByTagName('a', block);
}

/**
 * A link's path on the article's own site, without a trailing slash: "/" is the site's home.
 *
 * @param href - The link's address.
 * @param articleUrl - The article's page.
 * @returns The path, or null for another site's page or without the article's address.
 */
function sitePath(href: string | undefined, articleUrl: string | null): string | null {
    if (!articleUrl || !href || !URL.canParse(href, articleUrl))
        return null;

    const target = new URL(href, articleUrl);
    const host = (url: URL) => url.hostname.replace(/^www\./, '');

    return host(target) === host(new URL(articleUrl)) ? target.pathname.replace(/\/+$/, '') || '/' : null;
}

/**
 * The post an embedded tweet or Reddit post links to: the last link loose in the quote that points to one. Without the
 * site's script, such an embed is a plain quote ending in "— Jane Doe (@jane) December 3, 2026".
 *
 * @param blockquote - A <blockquote>.
 * @returns The post's address, or null for an ordinary quote.
 */
export function socialPostUrl(blockquote: DomNode): string | null {
    // Only a link loose in the quote, as the embed's attribution puts it: one inside a paragraph is the text citing a post.
    const links = 'children' in blockquote ? blockquote.children.filter((node) => 'name' in node && node.name === 'a') : [];

    return (
        links
            .map((link) => ('attribs' in link ? link.attribs.href?.trim() : undefined) ?? '')
            .filter((href) => SOCIAL_POST.test(href))
            .at(-1) ?? null
    );
}

/**
 * The blocks a feed repeats in most of its articles (a membership plea, a newsletter box): fingerprints of text found
 * among the first 3 or last 6 blocks of at least 3 articles and half of those with content, most frequent first.
 *
 * @param contentHtmls - The sanitized HTML of one fetch's articles.
 * @returns At most 20 fingerprints ({@link fingerprint} of the block's text).
 */
export function findRepeatedBlocks(contentHtmls: string[]): string[] {
    const articles = contentHtmls.filter((html) => html.trim());

    if (articles.length < REPEATED_MIN_ARTICLES)
        return [];

    const counts = new Map<string, number>();

    for (const html of articles) {
        // A heading ("Ingredients", "Final thoughts") is the article's structure even when every article has it.
        const candidates = edgeBlocks(parseDocument(html)).filter((block) => !isSectionHeading(block));

        for (const print of new Set(candidates.map(blockFingerprint).filter(Boolean)))
            counts.set(print, (counts.get(print) ?? 0) + 1);
    }

    return [...counts]
        .filter(([, count]) => count >= REPEATED_MIN_ARTICLES && count >= articles.length * REPEATED_MIN_SHARE)
        .sort((a, b) => b[1] - a[1])
        .slice(0, REPEATED_MAX)
        .map(([print]) => print);
}

/**
 * Removes the feed's repeated blocks from the article's edges, unless they are more than half of its text.
 *
 * @param document - The parsed article, changed in place.
 * @param repeatedBlocks - The feed's repeated blocks.
 */
function dropRepeatedBlocks(document: Document, repeatedBlocks: ReadonlySet<string>): void {
    const repeated = edgeBlocks(document).filter((block) => repeatedBlocks.has(blockFingerprint(block)));
    const repeatedText = repeated.reduce((total, block) => total + DomUtils.textContent(block).trim().length, 0);

    if (repeatedText > DomUtils.textContent(document).trim().length * REPEATED_MAX_TEXT_SHARE)
        return;

    for (const block of repeated)
        DomUtils.removeElement(block);
}

/**
 * The article's first 3 and last 6 block elements with text, each once.
 *
 * @param document - The parsed article.
 * @returns Those blocks.
 */
function edgeBlocks(document: Document): DomNode[] {
    // Block elements only: loose text and an inline link ("…published on <a>Mongabay</a>") are part of a sentence.
    const blocks = topBlocks(document).filter((node) => 'name' in node && EDGE_BLOCKS.has(node.name) && DomUtils.textContent(node).trim());

    return [...new Set([...blocks.slice(0, REPEAT_HEAD), ...blocks.slice(-REPEAT_TAIL)])];
}

/**
 * Whether a block is a section heading: an <h1>–<h6>, or a paragraph that is only bold text ("<p><strong>Notes</strong></p>").
 *
 * @param block - A top-level block.
 * @returns True for a heading.
 */
function isSectionHeading(block: DomNode): boolean {
    if (!('name' in block))
        return false;

    const content = 'children' in block ? block.children.filter((node) => 'name' in node || DomUtils.textContent(node).trim()) : [];
    const only = content.length === 1 ? content[0]! : null;

    return /^h[1-6]$/.test(block.name) || (block.name === 'p' && only !== null && 'name' in only && (only.name === 'strong' || only.name === 'b'));
}

/**
 * A block's fingerprint, compared across a feed's articles.
 *
 * @param block - A top-level block.
 * @returns The fingerprint of its text.
 */
function blockFingerprint(block: DomNode): string {
    // Without a closing sign-off sentence: a plea glued to each article's own sign-off is the same block in every article.
    return fingerprint(DomUtils.textContent(block).replace(/\s+/g, ' ').trim().replace(FOOTER_SENTENCE, ''));
}

/**
 * The part of {@link cleanArticle} that looks through the whole article rather than its edges: "Read:" lines, pull
 * quotes repeated right after themselves, clutter lines and headings' self-links.
 *
 * @param document - The parsed article, changed in place.
 * @param articleUrl - The article's own page.
 */
function cleanThroughout(document: Document, articleUrl: string | null): void {
    for (const paragraph of DomUtils.getElementsByTagName('p', document)) {
        const previous = DomUtils.prevElementSibling(paragraph);
        const text = DomUtils.textContent(paragraph).trim();
        const repeatsPrevious = previous?.name === 'p' && text.length >= REPEAT_MIN_TEXT && DomUtils.textContent(previous).trim() === text;

        if (isInlineLinkLine(paragraph) || repeatsPrevious)
            DomUtils.removeElement(paragraph);
    }

    for (const element of DomUtils.getElementsByTagName((name) => CLUTTER_HOSTS.has(name), document)) {
        if (CLUTTER_LINE.test(DomUtils.textContent(element).replace(/\s+/g, ' ').trim()))
            DomUtils.removeElement(element);
    }

    for (const heading of DomUtils.getElementsByTagName((name) => /^h[1-6]$/.test(name), document))
        unlinkSelfLink(heading, articleUrl);
}

/**
 * The article's top-level blocks: the document's children, or those of the one element that wraps everything.
 *
 * @param document - The parsed article.
 * @returns Its blocks, in order.
 */
function topBlocks(document: Document): DomNode[] {
    const nodes = document.children.filter((node) => 'name' in node || DomUtils.textContent(node).trim());
    const only = nodes.length === 1 ? nodes[0]! : null;

    return only && 'children' in only && 'name' in only && WRAPPERS.has(only.name) ? only.children : document.children;
}

/**
 * Whether a block is a feed's sign-off rather than the article: its text is a known footer, or it is only a "read
 * more" link.
 *
 * @param block - A top-level block.
 * @returns True for a footer.
 */
function isFooter(block: DomNode): boolean {
    const text = htmlToText(DomUtils.getOuterHTML(block));

    if (FOOTER_BLOCKS.some((pattern) => pattern.test(text)))
        return true;

    const links = 'name' in block ? DomUtils.getElementsByTagName('a', block) : [];

    // A "more…" or "Read more" that links nowhere is the feed's cut marker.
    if (links.length === 0)
        return isReadMoreLabel(text);

    return links.length === 1 && htmlToText(DomUtils.getOuterHTML(links[0]!)) === text && isReadMoreLabel(text);
}

/**
 * Whether a block is a list of links rather than text: mostly link text over two or more links, or two or more lines
 * that each start with a link ("Best RPGs: Grand adventures").
 *
 * @param block - A top-level block.
 * @returns True for a link list.
 */
function isLinkBlock(block: DomNode): boolean {
    if (!('name' in block))
        return false;

    const links = DomUtils.getElementsByTagName('a', block);
    const text = DomUtils.textContent(block).replace(/\s+/g, '');
    const linkText = links.map((link) => DomUtils.textContent(link).replace(/\s+/g, '')).join('');

    // A paragraph is the author's own sentence or reference unless it is three or more links and nothing else
    // ("Download the paper and the dataset." stays); a list or a container is judged by its share of link text.
    const isParagraph = block.name === 'p';
    const outside = links.reduce((rest, link) => rest.replace(DomUtils.textContent(link).replace(/\s+/g, ''), ''), text);
    const isMostlyLinks = isParagraph
        ? links.length >= PARAGRAPH_LINKS_MIN && !/[\p{L}\p{N}]/u.test(outside)
        : links.length >= LINK_BLOCK_MIN_LINKS && linkText.length >= text.length * LINK_BLOCK_MIN_SHARE;

    if (isMostlyLinks)
        return true;

    // One label line may open the list ("Grand Theft Auto 6") when three or more link lines follow it.
    const lines = lineStarts(block);
    const linkLines = lines[0] === false && lines.length > LABELLED_LIST_MIN_LINES ? lines.slice(1) : lines;

    return linkLines.length >= LINK_BLOCK_MIN_LINKS && linkLines.every(Boolean);
}

/**
 * For each line of a block (list items, paragraphs and <br>-separated lines), whether it starts with a link.
 *
 * @param block - A top-level block.
 * @returns One entry per line with text.
 */
function lineStarts(block: DomNode): boolean[] {
    const starts: boolean[] = [];
    let lineOpen = false;
    const visit = (node: DomNode, inLink: boolean): void => {
        if (!('name' in node)) {
            if (!lineOpen && DomUtils.textContent(node).trim()) {
                starts.push(inLink);
                lineOpen = true;
            }

            return;
        }

        const breaks = node.name === 'br' || LINE_BLOCKS.has(node.name);

        lineOpen &&= !breaks;

        for (const child of 'children' in node ? node.children : [])
            visit(child, inLink || (node.name === 'a' && 'attribs' in node && Boolean(node.attribs.href)));

        lineOpen &&= !breaks;
    };

    visit(block, false);

    return starts;
}

/**
 * Whether a block is a <ul> or <ol> of links.
 *
 * @param block - A top-level block.
 * @returns True for a list of links.
 */
function isLinkList(block: DomNode): boolean {
    return 'name' in block && (block.name === 'ul' || block.name === 'ol') && isLinkBlock(block);
}

/**
 * Whether a block reads as a heading: an <h1>–<h6>, or a short line with no closing punctuation ("Further Reading").
 *
 * @param block - A top-level block.
 * @returns True for a heading.
 */
function isHeading(block: DomNode): boolean {
    const text = DomUtils.textContent(block).trim();

    return ('name' in block && /^h[1-6]$/.test(block.name)) || (text.split(/\s+/).length <= HEADING_MAX_WORDS && !/[.!?…,;]$/.test(text));
}

/**
 * Whether a block is the author's title for the links under it: a heading, or a line of any length that ends in a colon
 * ("Here are the best things I read this week:").
 *
 * @param block - The block above the links.
 * @returns False for the heading of a related-links list, and for a line that invites the reader to more of the site.
 */
function isTitle(block: DomNode): boolean {
    const text = DomUtils.textContent(block).trim();

    return !isRelatedHeading(block) && (isHeading(block) || (text.endsWith(':') && !INVITES.test(text)));
}

/**
 * Whether a block is only the heading of a related-links list.
 *
 * @param block - A top-level block.
 * @returns True for "Related Content:" and the like.
 */
function isRelatedHeading(block: DomNode): boolean {
    return RELATED_HEADING.test(DomUtils.textContent(block).trim());
}

/**
 * Whether a paragraph only points to another article: a "Read:" or "Related:" label and then one link, nothing else.
 *
 * @param paragraph - A <p>.
 * @returns True for such a line.
 */
function isInlineLinkLine(paragraph: DomNode): boolean {
    const text = DomUtils.textContent(paragraph).trim();
    const label = text.match(LINK_LINE_LABEL)?.[0];
    const links = 'name' in paragraph ? DomUtils.getElementsByTagName('a', paragraph) : [];

    return label !== undefined && links.length === 1 && DomUtils.textContent(links[0]!).trim() === text.slice(label.length).trim();
}

/**
 * Removes a heading's link to a part of the article itself (Smashing's "#before-you-begin"), keeping its text.
 *
 * @param heading - An <h1>–<h6>, changed in place.
 * @param articleUrl - The article's own page.
 */
function unlinkSelfLink(heading: DomNode, articleUrl: string | null): void {
    const content = 'children' in heading ? heading.children.filter((node) => 'name' in node || DomUtils.textContent(node).trim()) : [];
    const only = content.length === 1 ? content[0]! : null;
    const link = only && 'name' in only && only.name === 'a' ? only : null;
    const href = link && 'attribs' in link ? link.attribs.href : undefined;

    if (!link || !href || !(isFragment(href) || isSamePage(href, articleUrl)))
        return;

    for (const child of [...('children' in link ? link.children : [])])
        DomUtils.prepend(link, child);

    DomUtils.removeElement(link);
}

/**
 * Whether a link points to a part of the article's own page.
 *
 * @param href - The link's address.
 * @param articleUrl - The article's page.
 * @returns True for the page plus a fragment.
 */
function isSamePage(href: string, articleUrl: string | null): boolean {
    if (!articleUrl || !URL.canParse(href, articleUrl))
        return false;

    const target = new URL(href, articleUrl);
    const page = new URL(articleUrl);

    return target.hash.length > 1 && target.origin === page.origin && target.pathname === page.pathname;
}

/**
 * Whether a node is or holds an image, a figure or an embed.
 *
 * @param node - Any node.
 * @returns True when it does.
 */
function hasMedia(node: DomNode): boolean {
    return 'name' in node && DomUtils.getElementsByTagName((name) => MEDIA.has(name), node).length > 0;
}
