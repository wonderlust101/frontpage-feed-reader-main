// Telling a feed's markup from the tags its text only talks about ("the <video> element").

import { encode } from 'html-entities';
import type { parseFeed } from '@rowanmanning/feed-parser';
import { MAX_DEPTH } from './html-limits';
import { NON_TEXT_TAGS } from './sanitize';

export type FeedElement = ReturnType<typeof parseFeed>['items'][number]['element'];

// What a title is really formatted with, in pairs.
const TITLE_TAGS = new Set([
    ...['a', 'abbr', 'b', 'bdi', 'big', 'cite', 'code', 'del', 'div', 'em', 'font', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'i', 'ins', 'kbd'],
    ...['mark', 'nobr', 'p', 'q', 's', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'time', 'tt', 'u'],
    ...NON_TEXT_TAGS,
]);

const LINE_BREAKS = new Set(['br', 'hr', 'wbr']);

// A tag without attributes, and the letter right behind it; what follows the name can be the rest of a type (Map<string, number>).
const BARE_TAG = /<\/?([a-z][\w:.-]*)[^<>="']*>(?=([\p{L}\p{N}“‘])?)/giu;

const HAS_TAG = /<[a-z!/]/i;

// What only markup has: an end tag, an attribute, a line break, or text right behind a tag (one that is a word has a space there).
const IS_MARKUP = /<\/[a-z]|<[a-z][\w-]*\s[^<>]*=|<(?:br|hr)\b|<[a-z][\w-]*>[\p{L}\p{N}“‘]/iu;

const VOID_TAGS = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

/**
 * A title with the tags it only names written out as text, so reading it as HTML keeps them.
 *
 * @remarks Feeds escape both alike, so it goes by use: formatting comes in pairs, has attributes or stands right before its
 * text (the feed may have cut off its end), and a tag nobody formats a title with is a word of it.
 * @param title - The title as the feed parser gives it.
 * @returns HTML.
 * @example
 * titleHtml('Styling <audio> for <em>everybody</em>') // → 'Styling &lt;audio&gt; for <em>everybody</em>'
 */
export function titleHtml(title: string | null | undefined): string {
    const text = title ?? '';
    const names = (slash: string) => new Set([...text.matchAll(/<(\/?)([a-z][\w-]*)/gi)].flatMap(([, end, name]) => (end === slash ? [name!.toLowerCase()] : [])));
    const opened = names('');
    const closed = names('/');

    return text.replace(BARE_TAG, (tag, written: string, letterBehind: string | undefined) => {
        const name = written.toLowerCase();
        const isFormatting = LINE_BREAKS.has(name) || (TITLE_TAGS.has(name) && (letterBehind !== undefined || (opened.has(name) && closed.has(name))));

        return isFormatting ? tag : encode(tag);
    });
}

/**
 * An Atom text field that isn't declared as HTML: plain text, whose tags are words. Many feeds put HTML there all the same.
 *
 * @param text - The field, decoded once by the XML parser.
 * @returns It as HTML when it is text that names a tag; null when it names none, or is HTML.
 */
export function namedTagsHtml(text: string): string | null {
    return HAS_TAG.test(text) && !IS_MARKUP.test(text) ? encode(text) : null;
}

/**
 * The HTML inside an Atom `type="xhtml"` element: real elements of the feed's XML, not text to decode, so a tag escaped in
 * it stays escaped.
 *
 * @param element - The element, or null.
 * @returns The HTML inside its one `<div>` (or inside itself without one), or null without an element.
 */
export function xhtmlInside(element: FeedElement | null | undefined): string | null {
    return element ? childrenHtml(element.findElementWithName('div') ?? element, 0) : null;
}

/**
 * An element's children as HTML.
 *
 * @param element - The element.
 * @param depth - How deep it is; past MAX_DEPTH nothing more is read.
 * @returns The HTML.
 */
function childrenHtml(element: FeedElement, depth: number): string {
    if (depth > MAX_DEPTH)
        return '';

    return element.children
        .map((child) => {
            if (typeof child === 'string')
                return encode(child);

            const attributes = Object.entries(child.attributes).map(([name, value]) => ` ${name}="${encode(value)}"`).join('');
            const start = `<${child.name}${attributes}>`;

            return VOID_TAGS.has(child.name) ? start : `${start}${childrenHtml(child, depth + 1)}</${child.name}>`;
        })
        .join('');
}
