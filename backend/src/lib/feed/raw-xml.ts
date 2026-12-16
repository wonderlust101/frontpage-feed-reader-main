import { UnprocessableEntityError, WebPageError } from '../../errors';
import { findBodyFeedLinks, findFeedLink } from './discover';

// How far into the document to look for the root element; it's always near the top.
const HEAD_CHARS = 4096;

// An HTML page announces itself in its first few lines.
const HTML_SNIFF_CHARS = 2048;

const TAIL_CHARS = 4096;

/**
 * Keeps only the first `max` items, by a text scan before parsing, because the parser slows down badly on huge feeds.
 * The document is closed again so it stays valid XML.
 *
 * @param xml - The feed's XML.
 * @param max - How many items to keep.
 * @returns The XML (cut after item `max` when there were more) and whether it was cut.
 */
export function limitItems(xml: string, max: number): { xml: string; limited: boolean } {
    const closingTag = /<\/(item|entry)\s*>/gi;
    let lastKeptItem: RegExpExecArray | null = null;

    for (let keptCount = 0; keptCount < max; keptCount++) {
        lastKeptItem = closingTag.exec(xml);

        if (!lastKeptItem)
            return { xml, limited: false };
    }

    const keptXml = xml.slice(0, closingTag.lastIndex);
    const hasMoreItems = /<(item|entry)[\s>]/i.test(xml.slice(closingTag.lastIndex));

    if (!lastKeptItem || !hasMoreItems)
        return { xml, limited: false };

    const isAtom = lastKeptItem[1]?.toLowerCase() === 'entry';

    return { xml: `${keptXml}\n${closingRootTag(xml, isAtom)}\n`, limited: true };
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
 * The tag that closes the document, to re-close it after {@link limitItems} cuts it.
 *
 * @param xml - The feed's XML.
 * @param isAtom - Whether its items are Atom `<entry>` elements.
 * @returns `</feed>`, `</rdf:RDF>` or `</channel></rss>`.
 */
function closingRootTag(xml: string, isAtom: boolean): string {
    if (isAtom)
        return '</feed>';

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
