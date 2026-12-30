import { decode } from 'html-entities';
import sanitize from 'sanitize-html';
import { NON_TEXT_TAGS } from './sanitize';
import { isOnlyLinkText, LINK_LINE_MAX_TEXT } from './text';

// More links than this is a list of links (a roundup), which is something to read.
const LINK_ONLY_MAX_LINKS = 2;

// An address shown as its own link text (hnrss.org's "Article URL: https://…") is a link, however long, not a summary.
const WEB_ADDRESS = /https?:\/\/\S+/g;

// Pictures, players and embeds, and the reader's cards for players it can't play: content even with no text.
const MEDIA = /<(?:img|picture|video|audio|iframe)\b|\bdata-media=/i;

/**
 * Whether an item's body gives the reader nothing to read: no text and no media (a feed that sends only a title, or
 * Sportsnet's empty video box), or one or two short links' text (Hacker News's "Comments", hnrss.org's link labels).
 *
 * @remarks A wrong true hides an article behind a link, so captions count as text (htmlToText drops them, for
 * summaries) and a long text inside a link is a summary, not a link.
 * @param html - The article HTML, as stored or as the reader cleaned it.
 * @returns True when the article has to be read on its site.
 */
export function hasNothingToRead(html: string): boolean {
    if (MEDIA.test(html))
        return false;

    const text = textWithCaptions(html);
    const links = html.match(/<a\b/gi)?.length ?? 0;

    return !text || (text.replace(WEB_ADDRESS, '').length <= LINK_LINE_MAX_TEXT && links <= LINK_ONLY_MAX_LINKS && isOnlyLinkText(html));
}

/**
 * All of an HTML fragment's text, captions included (htmlToText leaves them out, for summaries).
 *
 * @param html - The HTML.
 * @returns The text, trimmed.
 */
export function textWithCaptions(html: string): string {
    return decode(sanitize(html, { allowedTags: [], allowedAttributes: {}, nonTextTags: NON_TEXT_TAGS })).trim();
}
