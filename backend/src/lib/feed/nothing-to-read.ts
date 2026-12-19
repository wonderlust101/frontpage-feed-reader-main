import { htmlToText, isOnlyLinkText } from './sanitize';

// More links than this is a list of links (a roundup), which is something to read.
const LINK_ONLY_MAX_LINKS = 2;

// Pictures, players and embeds, and the reader's cards for players it can't play: content even with no text.
const MEDIA = /<(?:img|picture|video|audio|iframe)\b|\bdata-media=/i;

/**
 * Whether an item's body gives the reader nothing to read: no text and no media (a feed that sends only a title, or
 * Sportsnet's empty video box), or one or two links' text (Hacker News's "Comments", hnrss.org's link labels).
 *
 * @param html - The article HTML, as stored or as the reader cleaned it.
 * @returns True when the article has to be read on its site.
 */
export function hasNothingToRead(html: string): boolean {
    if (MEDIA.test(html))
        return false;

    const links = html.match(/<a\b/gi)?.length ?? 0;

    return !htmlToText(html) || (links <= LINK_ONLY_MAX_LINKS && isOnlyLinkText(html));
}
