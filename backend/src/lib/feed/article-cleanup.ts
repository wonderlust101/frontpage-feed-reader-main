// Takes what a feed adds around an article out of its body, at read time: sign-offs, cross-post notes, "read more" links.

import { DomUtils, type parseDocument } from 'htmlparser2';
import { FOOTER_BLOCKS, isReadMoreLabel } from './boilerplate';
import { htmlToText } from './sanitize';

type Document = ReturnType<typeof parseDocument>;
type DomNode = Document['children'][number];

// The end of an article loses at most this many blocks: past that it's probably the article.
const TRAILING_MAX = 4;

const WRAPPERS = new Set(['div', 'article', 'section']);
const MEDIA = new Set(['img', 'picture', 'figure', 'iframe', 'video', 'audio']);

/**
 * Removes a feed's own sign-off from the end of an article: "The post … appeared first on …", "originally published
 * on", tag lists, comment links and "read more" links. Stops at the first block that is the article's own.
 *
 * @param document - The parsed article, changed in place.
 */
export function cleanArticle(document: Document): void {
    const blocks = topBlocks(document).filter((node) => DomUtils.textContent(node).trim() || hasMedia(node));
    let removed = 0;

    // The first block always stays, so an article is never emptied; a block with an image is the article's own.
    for (const block of blocks.slice(1).reverse()) {
        if (removed === TRAILING_MAX || hasMedia(block) || !isFooter(block))
            break;

        DomUtils.removeElement(block);
        removed += 1;
    }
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
 * Whether a node is or holds an image, a figure or an embed.
 *
 * @param node - Any node.
 * @returns True when it does.
 */
function hasMedia(node: DomNode): boolean {
    return 'name' in node && DomUtils.getElementsByTagName((name) => MEDIA.has(name), node).length > 0;
}
