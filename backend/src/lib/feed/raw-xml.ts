import { UnprocessableEntityError, WebPageError } from '../../errors';
import { parseFeedDate } from './dates';
import { findBodyFeedLinks, findFeedLink } from './discover';

interface ItemEnd {
    /** Where the text after the item starts. */
    index: number;
    prefix: string;
    name: string;
}

// How far into the document to look for the root element; it's always near the top.
const HEAD_CHARS = 4096;

// An HTML page announces itself in its first few lines.
const HTML_SNIFF_CHARS = 2048;

const TAIL_CHARS = 4096;

/**
 * Keeps only `max` items, by a text scan before parsing, because the parser slows down badly on huge feeds: the first
 * ones, or the last ones of a feed that lists its oldest first. The document stays valid XML.
 *
 * @remarks Counts what the parser counts: it also reads items with a namespace prefix (`<atom:entry>`) and empty ones
 * (`<item/>`).
 * @param xml - The feed's XML.
 * @param max - How many items to keep.
 * @param isCut - Whether the document is only the start of a feed over the size limit: then its last, half item goes too.
 * @returns The XML (without the other items when there were more) and whether it was cut.
 * @throws {UnprocessableEntityError} `too_large` (422) when that start holds no whole item, or the feed's oldest ones: its
 * new articles would never be read.
 */
export function limitItems(xml: string, max: number, isCut = false): { xml: string; limited: boolean } {
    const { start, ends, isCutOff } = findItems(xml);

    if (isCut && (ends.length === 0 || isOldestFirst(xml, start, ends)))
        throw new UnprocessableEntityError('too_large', 'The feed is over the size limit');

    const lastKept = ends[isCut ? Math.min(max, ends.length) - 1 : max - 1];

    if (!lastKept || (!isCut && ends.length === max && !isCutOff))
        return { xml, limited: false };

    if (ends.length > max && isOldestFirst(xml, start, ends))
        return { xml: xml.slice(0, start) + xml.slice(ends[ends.length - max - 1]!.index), limited: true };

    const closing = lastKept.name === 'entry' ? `</${lastKept.prefix}feed>` : closingRssTag(xml);

    return { xml: `${xml.slice(0, lastKept.index)}\n${closing}\n`, limited: true };
}

/**
 * Refuses an empty response or a web page before parsing, so they fail fast.
 *
 * @param xml - The response as text.
 * @param pageUrl - Where it came from (the final URL), to resolve a web page's feed link against.
 * @throws {UnprocessableEntityError} `not_a_feed` (422) for an empty response.
 * @throws {WebPageError} `not_a_feed` (422) for an HTML page, with the feed it links to.
 */
export function rejectNonFeeds(xml: string, pageUrl: string): void {
    if (!xml.trim())
        throw new UnprocessableEntityError('not_a_feed', 'The response was empty');

    if (looksLikeHtmlPage(xml)) {
        const feedLink = findFeedLink(xml, pageUrl);

        throw new WebPageError(pageUrl, feedLink, { bodyLinks: feedLink ? [] : findBodyFeedLinks(xml, pageUrl) });
    }
}

/**
 * Whether the document is RSS 1.0, whose root element is `<rdf:RDF>`.
 *
 * @param xml - The feed's XML.
 * @returns True when `<rdf:RDF>` appears near the top.
 */
export function isRdf(xml: string): boolean {
    return /<rdf:rdf[\s>]/i.test(xml.slice(0, HEAD_CHARS));
}

/**
 * Whether the feed was cut off and only partly parsed.
 *
 * @param xml - The feed's XML.
 * @returns True when it never closes its root element (`</rss>`, `</feed>` or `</rdf:RDF>`).
 */
export function looksTruncated(xml: string): boolean {
    // Ignore trailing comments/processing instructions (e.g. cache stats some CMSs append).
    const tail = xml
        .slice(-TAIL_CHARS)
        .replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>/g, '')
        .trimEnd()
        .toLowerCase();

    return !/<\/(rss|feed|rdf:rdf)>\s*$/.test(tail);
}

/**
 * Where the document's items are.
 *
 * @param xml - The feed's XML.
 * @returns Where the first item starts, for each item where it ends, its prefix (`atom:`) and its name, and whether the
 * document stops inside one.
 */
function findItems(xml: string): { start: number; ends: ItemEnd[]; isCutOff: boolean } {
    const tag = /<!--|<!\[CDATA\[|<(\/?)([\w.-]+:)?(item|entry)(?:\s[^<>]*)?\/?>/gi;
    const ends: ItemEnd[] = [];
    let start = -1;
    // The item being read; one with another name or prefix inside it is a part of it.
    let open: string | null = null;

    for (let match = tag.exec(xml); match; match = tag.exec(xml)) {
        const [text, slash, prefix = '', name] = match;

        // Not markup: an article about RSS can hold "</item>", and so can a comment.
        if (!name) {
            const textEnd = xml.indexOf(text === '<!--' ? '-->' : ']]>', tag.lastIndex);

            if (textEnd === -1)
                break;

            tag.lastIndex = textEnd;
            continue;
        }

        if (start === -1)
            start = match.index;

        const kind = `${prefix}${name}`;

        if (open !== null && open !== kind)
            continue;

        if (slash || text.endsWith('/>')) {
            ends.push({ index: tag.lastIndex, prefix, name: name.toLowerCase() });
            open = null;
        } else {
            open = kind;
        }
    }

    return { start, ends, isCutOff: open !== null };
}

/**
 * Whether a feed lists its oldest item first, by the dates of its first, middle and last items. The middle one keeps
 * an old item pinned to the top from turning a feed around.
 *
 * @param xml - The feed's XML.
 * @param start - Where its first item starts.
 * @param ends - Where each item ends.
 * @returns True when all three have a date and each is later than the one before.
 */
function isOldestFirst(xml: string, start: number, ends: ItemEnd[]): boolean {
    const dateOf = (item: number) => {
        const text = xml.slice(ends[item - 1]?.index ?? start, ends[item]!.index);

        return parseFeedDate(/<(?:[\w.-]+:)?(?:pubDate|published|updated|date)(?:\s[^<>]*)?>(?:<!\[CDATA\[)?([^<\]]+)/i.exec(text)?.[1]);
    };
    const [first, middle, last] = [0, Math.floor(ends.length / 2), ends.length - 1].map(dateOf);

    // ISO dates, so they compare as text.
    return !!first && !!middle && !!last && first < middle && middle < last;
}

/**
 * The tag that closes an RSS document, to re-close it after {@link limitItems} cuts it.
 *
 * @param xml - The feed's XML.
 * @returns `</rdf:RDF>` or `</channel></rss>`.
 */
function closingRssTag(xml: string): string {
    if (isRdf(xml))
        return '</rdf:RDF>';

    return '</channel></rss>';
}

/**
 * Whether the response is a web page rather than a feed.
 *
 * @param xml - The response as text.
 * @returns True when it starts like HTML and has no `<rss>`, `<feed>` or `<rdf:RDF>` near the top.
 */
function looksLikeHtmlPage(xml: string): boolean {
    const head = xml.slice(0, HTML_SNIFF_CHARS).toLowerCase();

    return /<!doctype html|<html[\s>]/.test(head) && !/<(rss|feed|rdf:rdf)[\s>]/.test(head);
}
