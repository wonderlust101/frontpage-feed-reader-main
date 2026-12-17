// Takes what a feed adds around an article out of its body, at read time: sign-offs, cross-post notes, "read more" links.

import { DomUtils, type parseDocument } from 'htmlparser2';
import { FOOTER_BLOCKS, isReadMoreLabel } from './boilerplate';
import { htmlToText } from './sanitize';

type Document = ReturnType<typeof parseDocument>;
type DomNode = Document['children'][number];

// The end of an article loses at most this many blocks, and its start this many: past that it's probably the article.
const TRAILING_MAX = 4;
const LEADING_MAX = 2;

// A block is a link list when it has at least this many links and they are at least this share of its text.
const LINK_BLOCK_MIN_LINKS = 2;
const LINK_BLOCK_MIN_SHARE = 0.7;
const LABELLED_LIST_MIN_LINES = 3;

// A line of at most this many words with no closing punctuation reads as a heading.
const HEADING_MAX_WORDS = 6;

// The heading of a related-links list ("Related Content:", "More from The Verge").
const RELATED_HEADING = /^(?:related(?: content| reading| stories| articles)?|more from .{1,40}|read next|you might also like|keep exploring|discover more)\s*:?$/i;

// A line that only points to another article: "Read: <a>…</a>", "Related: <a>…</a>".
const LINK_LINE_LABEL = /^(?:Related|Read|See also|More)\s*:\s*/i;

const WRAPPERS = new Set(['div', 'article', 'section']);
const MEDIA = new Set(['img', 'picture', 'figure', 'iframe', 'video', 'audio']);
const LINE_BLOCKS = new Set(['p', 'li', 'div', 'ul', 'ol', 'dt', 'dd', 'blockquote', 'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

/**
 * Removes what a feed adds around an article: at the end, its sign-off ("The post … appeared first on …", "originally
 * published on", tag lists, comment and "read more" links) and related-link lists; at the start, a link list; and
 * anywhere, a "Read:" line that is only a link. Stops at the first block that is the article's own, and never removes
 * its last block or a block with an image.
 *
 * @param document - The parsed article, changed in place.
 */
export function cleanArticle(document: Document): void {
    for (const paragraph of DomUtils.getElementsByTagName('p', document)) {
        if (isInlineLinkLine(paragraph))
            DomUtils.removeElement(paragraph);
    }

    const blocks = topBlocks(document).filter((node) => DomUtils.textContent(node).trim() || hasMedia(node));
    // The last block always stays, so an article is never emptied.
    // A block with an image is the article's own, unless it is a link list (related stories with thumbnails).
    const removable = (block: DomNode | undefined): block is DomNode => blocks.length > 1 && block !== undefined && (!hasMedia(block) || isLinkBlock(block));
    const remove = (block: DomNode) => {
        DomUtils.removeElement(block);
        blocks.splice(blocks.indexOf(block), 1);
    };

    for (let removed = 0; removed < TRAILING_MAX; removed++) {
        const last = blocks.at(-1);

        if (!removable(last) || !isTrailingClutter(last, blocks))
            break;

        remove(last);
    }

    for (let removed = 0; removed < LEADING_MAX; removed++) {
        const first = blocks[0];
        const next = blocks[1];

        // Only a list: an opening paragraph full of links is the article citing its source.
        if (!removable(first) || !(isLinkList(first) || (isRelatedHeading(first) && next && isLinkList(next))))
            break;

        remove(first);
    }
}

/**
 * Whether the article's last block is something a feed added: its sign-off, a related-links list or its heading, or a
 * heading with nothing under it. A link list under its own heading ("References") is the article's, unless it holds
 * images (a promo).
 *
 * @param last - The last block.
 * @param blocks - All the article's blocks, `last` at the end.
 * @returns True when it can go.
 */
function isTrailingClutter(last: DomNode, blocks: DomNode[]): boolean {
    const before = blocks.at(-2);
    const isTitled = before !== undefined && isHeading(before) && !isRelatedHeading(before) && !hasMedia(last);
    const isHeadingElement = (block: DomNode) => 'name' in block && /^h[1-6]$/.test(block.name);
    const isEmptySection = isHeadingElement(last) && blocks.some((block) => !isHeadingElement(block));

    return isFooter(last) || isRelatedHeading(last) || isEmptySection || (isLinkBlock(last) && !isTitled);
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

    if (links.length >= LINK_BLOCK_MIN_LINKS && linkText.length >= text.length * LINK_BLOCK_MIN_SHARE)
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
 * Whether a node is or holds an image, a figure or an embed.
 *
 * @param node - Any node.
 * @returns True when it does.
 */
function hasMedia(node: DomNode): boolean {
    return 'name' in node && DomUtils.getElementsByTagName((name) => MEDIA.has(name), node).length > 0;
}
