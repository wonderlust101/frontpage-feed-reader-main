import { createHash } from 'node:crypto';
import { decode, encode } from 'html-entities';
import { parseFeed } from '@rowanmanning/feed-parser';
import type { FeedFormat, NormalizedFeed, NormalizedItem } from '@frontpage/shared';
import { UnprocessableEntityError } from '../../errors';
import { parseFeedDate } from './dates';
import { errorMessage, hasCode } from '../error-code';
import { namedTagsHtml, titleHtml, xhtmlInside } from './feed-markup';
import { withinLimits } from './html-limits';
import { isRdf, limitItems, looksTruncated, rejectNonFeeds } from './raw-xml';
import { COMMENTS_LABEL, READ_MORE_LABEL } from './boilerplate';
import { withoutRepeatedSentences } from './repeats';
import { sanitizeFeedHtml } from './sanitize';
import { excerpt, htmlToSummaryText, htmlToText, isOnlyLinkText, openingNote, truncate, withoutLeads } from './text';
import { hasNothingToRead, textWithCaptions } from './nothing-to-read';
import { resolveUrl } from './urls';

type ParsedFeed = ReturnType<typeof parseFeed>;

type ParsedItem = ParsedFeed['items'][number];

export interface NormalizeOptions {
    url: string;
    requestedUrl?: string;
    now?: number;
    /** The feed was over the size limit, and `xml` is only its start. */
    isCut?: boolean;
}

interface ItemContext {
    siteUrl: string;
    feedAuthor: string | null;
    now: number;
}

interface CollectedItems {
    items: NormalizedItem[];
    missingDates: number;
    duplicates: number;
    dropped: number;
    /** Whether reading stopped at READ_BUDGET_MS, before the last item. */
    outOfTime: boolean;
}

interface FeedProblems {
    itemLimitHit: boolean;
    /** How many items were read of a feed over the size limit; null when it wasn't. */
    sizeLimitAfter: number | null;
    missingDates: number;
    duplicates: number;
    dropped: number;
    /** How many items were read before the time ran out; null when it didn't. */
    outOfTimeAfter: number | null;
    noItems: boolean;
    truncated: boolean;
}

const BYTE_ORDER_MARK = /^\uFEFF/;

// The parser slows down with items² (20,000 items took about 2 minutes), so this cap matters most.
export const MAX_ITEMS = 500;

// Most real feeds take under 0.1 s, a 5 MB one about 1.5. Checked between items, so one feed holds the next ones up for
// little longer than this; what was read by then is kept.
const READ_BUDGET_MS = 2_000;

export const SUMMARY_MAX = 300;
const FALLBACK_TITLE_MAX = 80;
const TITLE_MAX = 300;
const AUTHOR_MAX = 200;
const DESCRIPTION_MAX = 1_000;
// The longest language tag in use ("zh-Hant-HK", "de-CH-1996") is a third of this. Every article in a list carries it.
const LANGUAGE_MAX = 35;
const CATEGORIES_MAX = 20;
const CATEGORY_MAX = 100;
const ID_MAX = 512;

/** What the id of an item that shares its link starts with. */
export const SHARED_LINK_ID_PREFIX = 'urn:frontpage:shared:';

// Content counts as the full article (not a teaser) when its text is at least 20% longer than the description's.
const FULL_CONTENT_RATIO = 1.2;

// With no description to compare against, content under this many characters is a teaser (Figma's 158, Nature's dated
// dek); from FULL_MIN_TEXT it is an article even when the description is the same text (a feed that sends it twice).
const PREVIEW_MAX_TEXT = 300;
const FULL_MIN_TEXT = 1_500;

// A feed whose items are at least this share previews, over at least this many items, sends previews: an item it marks
// full is a preview too unless its text is this many times the previews' median.
const PREVIEW_FEED_SHARE = 0.8;
const PREVIEW_FEED_MIN_ITEMS = 5;
const PREVIEW_FEED_FULL_FACTOR = 3;

// Text the feed cut off ("…", "[…]"), maybe followed by its "originally published on" or "The post … appeared" line.
const ENDS_CUT = /(?:…|\.\.\.|\[…\])(?:\s*(?:This (?:article|story) was originally published on|The post) .{1,200})?$/;

const PUBLISHED_TAGS = ['pubdate', 'published', 'issued', 'created', 'date', 'updated', 'modified'];
const UPDATED_TAGS = ['updated', 'modified', 'date'];

/**
 * Reads a feed's XML into one NormalizedFeed shape, whatever the format: missing fields get fallbacks, dates become
 * ISO 8601 UTC, HTML is sanitized, and sizes are capped. Problems that don't stop it become `warnings`.
 *
 * @param xml - The feed as text.
 * @param options - The final URL (relative links resolve against it), the URL asked for, and the clock.
 * @returns The feed, with its items newest first (undated ones last).
 * @throws {UnprocessableEntityError} `not_a_feed` (422) for an empty response, a web page (a WebPageError, with the
 * feed it links to) or XML that isn't RSS or Atom; `parse_error` (422) when nothing can be read; `too_large` (422) when
 * the start of a feed over the size limit is no use ({@link limitItems}).
 */
export function normalizeFeed(xml: string, options: NormalizeOptions): NormalizedFeed {
    const now = options.now ?? Date.now();
    const feedXml = xml.replace(BYTE_ORDER_MARK, '');

    // First: what is over the size limit and has no items is too large, whatever it is.
    const limited = limitItems(feedXml, MAX_ITEMS, options.isCut);

    rejectNonFeeds(feedXml, options.url);

    const feed = parseXml(limited.xml);

    const feedUrl = options.url;
    const siteUrl = resolveUrl(feed.url, feedUrl) ?? new URL('/', feedUrl).href;
    const siteHostname = new URL(siteUrl).hostname.replace(/^www\./, '');
    const feedAuthor = joinAuthors(feed.authors.map((author) => htmlToText(withinLimits(author.name))));
    const title = htmlToText(withinLimits(titleHtml(feed.title)));
    const language = feed.language?.trim() ?? '';
    // A feed that writes its title twice over ("Design MilkDesign Milk") keeps one copy; only a phrase (it has a space)
    // counts, so a name like "BonBon" stays whole. Every fetch saves the title again, so a stored one fixes itself.
    const titleHalf = title.slice(0, title.length / 2);
    const feedTitle = titleHalf.includes(' ') && titleHalf + titleHalf === title ? titleHalf : title;

    const collected = collectItems(feed.items, { siteUrl, feedAuthor, now });
    const summaries = withoutRepeatedSentences(collected.items.map((item) => item.summary));
    const items = settleFlags(collected.items.map((item, index) => ({ ...item, summary: summaries[index]! }))).sort(byNewestFirst);
    const newestItemDate = items[0]?.publishedAt ?? null;

    return {
        url: feedUrl,
        requestedUrl: options.requestedUrl ?? feedUrl,
        format: detectFormat(feed, feedXml),
        title: truncate(feedTitle, TITLE_MAX) || siteHostname,
        description: htmlToText(withinLimits(feed.description), DESCRIPTION_MAX) || null,
        siteUrl,
        imageUrl: resolveUrl(feed.image?.url, siteUrl),
        language: language.length <= LANGUAGE_MAX ? language || null : null,
        updatedAt: firstDate([feed.updated, feed.published], now) ?? newestItemDate,
        items,
        warnings: buildWarnings({
            itemLimitHit: limited.limited && !options.isCut,
            sizeLimitAfter: options.isCut ? items.length : null,
            missingDates: collected.missingDates,
            duplicates: collected.duplicates,
            dropped: collected.dropped,
            outOfTimeAfter: collected.outOfTime ? items.length : null,
            noItems: feed.items.length === 0,
            truncated: !options.isCut && looksTruncated(feedXml),
        }),
    };
}

/**
 * Runs the feed parser.
 *
 * @param xml - The feed's XML, already cut to MAX_ITEMS items.
 * @returns The parsed feed.
 * @throws {UnprocessableEntityError} `not_a_feed` (422) for XML that isn't RSS or Atom; `parse_error` (422) for
 * anything else it can't read.
 */
function parseXml(xml: string): ParsedFeed {
    try {
        return parseFeed(xml);
    } catch (err) {
        if (hasCode(err, 'INVALID_FEED'))
            throw new UnprocessableEntityError('not_a_feed', 'No RSS or Atom feed was found at this URL');

        throw new UnprocessableEntityError('parse_error', `The feed could not be parsed: ${errorMessage(err)}`);
    }
}

/**
 * Normalizes every item in feed order, skipping ones that fail and repeats of an id already seen, for READ_BUDGET_MS.
 *
 * @param rawItems - The parsed items.
 * @param context - What every item needs from its feed: where relative links point, the feed's author, the clock.
 * @returns The items kept, and how many had no date, repeated an id or failed (each count becomes a warning).
 * @throws {UnprocessableEntityError} `parse_error` (422) when the time runs out before one item is read.
 */
function collectItems(rawItems: ParsedItem[], context: ItemContext): CollectedItems {
    const seenIds = new Set<string>();
    const collected: CollectedItems = { items: [], missingDates: 0, duplicates: 0, dropped: 0, outOfTime: false };
    const deadline = performance.now() + READ_BUDGET_MS;

    for (const raw of rawItems) {
        if (performance.now() > deadline) {
            if (collected.items.length === 0)
                throw new UnprocessableEntityError('parse_error', 'The feed takes too long to read');

            collected.outOfTime = true;
            break;
        }

        let item: NormalizedItem;

        try {
            item = normalizeItem(raw, context);
        } catch {
            collected.dropped++;
            continue;
        }

        // Items that share a link are repeats only when they also have the same title and date.
        const key = item.sharedLinkId ?? item.id;

        if (seenIds.has(key)) {
            collected.duplicates++;
            continue;
        }

        seenIds.add(key);

        if (!item.publishedAt)
            collected.missingDates++;

        collected.items.push(item);
    }

    return collected;
}

// A description at least this long that ends without punctuation was cut by the feed (The Verge, freeCodeCamp), not
// written that way; a short one ("A poem") is a real dek.
const CUT_DESCRIPTION_MIN = 150;

/**
 * The text to summarise: the description, unless the feed cut it short and the content holds the rest.
 *
 * @param description - The description as text.
 * @param content - The content as text, all of it: a cut description is completed from it.
 * @returns The description, the content from where the description starts, or the description marked as cut.
 */
function summarySource(description: string, content: string): string {
    // A closing quote ends it, but not after a comma: "… his life, “Timberlake,”" was cut mid-sentence (Variety).
    const looksCut = /(?:…|\.\.\.)$/.test(description) || (description.length >= CUT_DESCRIPTION_MIN && !/(?:[.!?)\]]|(?<![,;:])["'”’])$/.test(description));

    if (!looksCut)
        return description;

    // The content often starts with the same words, after a share bar or a byline (Carbon Brief).
    const start = content.slice(0, 500).indexOf(description.slice(0, 40));

    if (start >= 0 && content.length > description.length)
        return content.slice(start);

    return /(?:…|\.\.\.)$/.test(description) ? description : `${description}…`;
}

// A summary of this many words or fewer is a stub, and so is a short call to action ("See what's new."): neither
// summarises. "A short excerpt." is three real words, so a stub is counted by words only up to two.
const STUB_MAX_WORDS = 2;
const CALL_TO_ACTION = /^(?:see|read|learn|find out|discover|click|tap|watch|listen|check out)\b[^.!?]{0,40}[.!?…]?$/i;

/**
 * The item's summary: from the description, else from the content, each from its first real paragraph
 * ({@link htmlToSummaryText}). A candidate that is empty once a copy of the title is dropped, or a stub, gives way to
 * the next; a stub is kept when nothing longer follows, and with nothing at all the list shows the title alone.
 *
 * @param parts - The description HTML ('' when it says nothing), the content HTML and text, and the title as text.
 * @returns The summary, at most SUMMARY_MAX characters, or ''.
 */
function itemSummary(parts: { description: string | null | undefined; content: string | null | undefined; contentText: string; titleText: string }): string {
    const { description, content, contentText, titleText } = parts;
    const note = openingNote(content);
    const descriptionText = htmlToSummaryText(description);
    // A description that repeats the content's italic note (WordPress's plain-text excerpt) gives way to the content,
    // unless a notice pattern drops all of the note: the content may put the story's first line in a heading (MIT).
    const descriptionSummary = note && note.includes(withoutLeads(descriptionText).slice(0, 40)) ? '' : descriptionText;
    const candidates = [descriptionSummary && summarySource(descriptionSummary, contentText), () => htmlToSummaryText(content)];

    let fallback = '';

    for (const candidate of candidates) {
        const text = typeof candidate === 'function' ? candidate() : candidate;
        const summary = excerpt(withoutTitle(withoutLeads(text), titleText), SUMMARY_MAX);

        if (summary.split(' ').length > STUB_MAX_WORDS && !CALL_TO_ACTION.test(summary))
            return summary;

        fallback ||= summary;
    }

    // Only stubs: the first one stands ("Twist. Crank. Repeat." is a real subtitle).
    return fallback;
}

/**
 * Drops a copy of the title from the start of a summary (Simon Willison's posts, Nature's corrections), so a summary
 * that only repeats the title becomes '' and the reader sees the title once.
 *
 * @param text - The summary text.
 * @param title - The item's title as text.
 * @returns The text after the title, or the text as it was.
 */
export function withoutTitle(text: string, title: string): string {
    const plain = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const wanted = plain(title);

    if (wanted.length < 8 || !plain(text).startsWith(wanted))
        return text;

    // Walk the text until its letters and digits cover the title's, then drop that much.
    // By code point, as `plain` counts them: a letter outside the basic plane ("𝐆") is two UTF-16 units.
    const wantedLength = [...wanted].length;
    let seen = 0;
    let end = 0;

    for (const char of text) {
        if (seen >= wantedLength)
            break;

        if (/[\p{L}\p{N}]/u.test(char))
            seen++;

        end += char.length;
    }

    return text.slice(end).replace(/^[\s.:;,!?\-–—|)\]"'”’]+/, '');
}

/**
 * Whether content is a preview that ends by sending the reader to the article: nothing follows its last link, which is
 * a "Read more" label (NN/g, The Verge) or the item's own page right after a cut ("…", Quanta).
 *
 * @remarks Own-page links alone aren't enough: full articles end in "originally featured on Fortune.com" too.
 * @param contentHtml - The sanitized content, whose links are absolute.
 * @param url - The item's link.
 * @returns True when the content ends in such a link.
 */
function endsWithReadMoreLink(contentHtml: string, url: string | null): boolean {
    // A "Comments" link may follow the way to the article (Ars Technica); it doesn't count as text after it.
    const last = [...contentHtml.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].filter((link) => !COMMENTS_LABEL.test(htmlToText(link[1]))).at(-1);
    const after = last && htmlToText(contentHtml.slice(last.index + last[0].length)).replace(/\b\d*\s*comments?\b/gi, '');

    if (!last || !/^[\s.…»›→]*$/.test(after ?? ''))
        return false;

    if (READ_MORE_LABEL.test(htmlToText(last[1])))
        return true;

    const href = URL.parse(last[0].match(/\bhref="([^"]+)"/)?.[1] ?? '');
    const page = URL.parse(url ?? '');
    const place = (link: URL) => `${link.hostname.replace(/^www\./, '')}${link.pathname.replace(/\/$/, '')}`;
    const isCut = /(?:…|\.\.\.)$/.test(htmlToText(contentHtml.slice(0, last.index)));

    // A link to a part of the page ("#comments") isn't the way to the rest of the article.
    return isCut && href !== null && page !== null && !href.hash && place(href) === place(page);
}

/**
 * One item in the NormalizedItem shape. Gaps get fallbacks: title from the summary, author from the feed, thumbnail
 * from the first media or content image, id from a hash.
 *
 * @remarks An item with no guid and no link gets an id hashed from its title, date and summary, never its place in the
 * feed: that shifts whenever a post is added above it, and every older post would be stored again as new.
 * @param item - The parsed item.
 * @param context - What every item needs from its feed.
 * @returns The normalized item.
 */
function normalizeItem(item: ParsedItem, context: ItemContext): NormalizedItem {
    const url = resolveUrl(item.url || guidAddress(item), context.siteUrl);
    const linkBase = url ?? context.siteUrl;

    const content = withinLimits(feedHtml(item, 'content') ?? item.content);
    const description = withinLimits(feedHtml(item, 'description') ?? item.description);
    // A description that is only a link label (Hacker News's "Comments") says nothing about the article.
    const descriptionText = isOnlyLinkText(description) ? '' : htmlToText(description);
    const contentText = htmlToText(content);
    const titleText = htmlToText(withinLimits(titleHtml(item.title)));
    const summary = itemSummary({ description: descriptionText && description, content, contentText, titleText });
    const contentHtml = articleBody({ content, contentText, description, descriptionText }, linkBase);

    const title = truncate(titleText, TITLE_MAX) || truncate(summary, FALLBACK_TITLE_MAX) || 'Untitled';
    const publishedAt = firstDate(rawText(item, PUBLISHED_TAGS), context.now);
    const authorNames = item.authors.map((author) => (htmlToText(withinLimits(author.name)) || htmlToText(withinLimits(author.email))).replace(/^by\s+/i, ''));
    const categoryNames = item.categories.map((category) => truncate(htmlToText(withinLimits(category.label || category.term)), CATEGORY_MAX));

    const imageUrl = itemImageUrl(item, contentHtml, linkBase);
    // A feed that sends the article only as its description (no content): the description is the body, judged on its own.
    const hasFullContent = content?.trim()
        ? isFullContent(contentText, descriptionText, contentHtml, url)
        : descriptionText.length >= FULL_MIN_TEXT && isFullContent(descriptionText, '', contentHtml, url);
    const fallbackIdKey = `${title}|${publishedAt ?? ''}|${summary}`;
    const ownId = item.id?.trim();

    return {
        id: itemId(ownId || url, fallbackIdKey),
        ...(!ownId && url && { sharedLinkId: `${SHARED_LINK_ID_PREFIX}${hash(`${url}|${title}|${publishedAt ?? ''}`)}` }),
        title,
        url,
        author: joinAuthors(authorNames) ?? context.feedAuthor,
        publishedAt,
        updatedAt: firstDate(rawText(item, UPDATED_TAGS), context.now) ?? publishedAt,
        summary,
        contentHtml,
        hasFullContent,
        isLinkOnly: hasNothingToRead(contentHtml),
        discussionUrl: discussionUrl(item, url, linkBase),
        imageUrl,
        categories: [...new Set(categoryNames.filter(Boolean))].slice(0, CATEGORIES_MAX),
    };
}

/**
 * An RSS item's guid when it is the item's address, which it is unless it says otherwise.
 *
 * @param item - The parsed item.
 * @returns A whole web address, or null.
 */
function guidAddress(item: ParsedItem): string | null {
    const guid = item.element.findElementWithName('guid');
    const text = guid?.textContent.trim() ?? '';

    // The XML parser writes `isPermaLink` in small letters.
    return /^https?:\/\//i.test(text) && guid?.getAttribute('ispermalink')?.toLowerCase() !== 'false' ? text : null;
}

/**
 * The item's article as stored: its content, or its description when it has none.
 *
 * @remarks A photo story (The Atlantic's In Focus) sends pictures as its content and its words only as the
 * description: the words go in front, without the description's own copy of a picture, unless a caption already
 * says them.
 * @param parts - The feed's content and description, as HTML and as text.
 * @param base - What relative addresses resolve against.
 * @returns Sanitized HTML.
 */
function articleBody(parts: { content: string | null; contentText: string; description: string | null; descriptionText: string }, base: string): string {
    const body = sanitizeFeedHtml(parts.content, base);
    // Compared without spacing and full stops: htmlToText joins and collapses text that a caption may wrap.
    const squash = (text: string) => text.replace(/[\s.]+/g, ' ').trim();
    const isPhotoStory =
        !parts.contentText && !!parts.descriptionText && !hasNothingToRead(body) && !squash(textWithCaptions(body)).includes(squash(parts.descriptionText));

    if (isPhotoStory)
        return `<p>${encode(parts.descriptionText)}</p>${body}`;

    return body || sanitizeFeedHtml(parts.description, base);
}

/**
 * The item's discussion page: RSS `<comments>` (Hacker News, Reddit), kept only when it's on another site than the
 * article. WordPress points `<comments>` at the post's own "#comments", which is the article, not a discussion.
 *
 * @param item - The parsed item.
 * @param url - The item's own link, or null.
 * @param base - What a relative address resolves against.
 * @returns The discussion's web address, or null.
 */
function discussionUrl(item: ParsedItem, url: string | null, base: string): string | null {
    // No namespace: slash:comments is a count of comments, and wfw:commentRss a feed of them.
    const element = item.element.findElementsWithName('comments').find((comments) => typeof comments.namespace !== 'string');
    const text = element?.textContent.trim();
    // An empty <comments> would resolve to the base address itself.
    const discussion = text ? URL.parse(resolveUrl(text, base) ?? '') : null;
    const host = (address: URL) => address.hostname.replace(/^www\./, '');

    // A name before the host (https://news.ycombinator.com@evil.example) hides where the link goes.
    if (!discussion || discussion.username || discussion.password)
        return null;

    // #comments and #respond are a post's own comments, even behind a feed proxy's address.
    const isOwnComments = /^#(?:comments|respond)$/.test(discussion.hash) || host(discussion) === host(URL.parse(url ?? base)!);

    return isOwnComments ? null : discussion.href;
}

/**
 * An item's HTML as the feed wrote it, decoded once by the XML parser. feed-parser decodes entities a second time, so
 * an escaped `<code>&lt;div&gt;</code>` would become a real `<div>` that the sanitizer then drops (Smashing Magazine).
 *
 * @param item - The parsed item.
 * @param field - RSS `content:encoded` or Atom `<content>`; RSS `<description>` or Atom `<summary>`.
 * @returns The HTML, or null to keep feed-parser's value: no such element, Atom text that names no tag, or HTML escaped
 * twice (no tag, but an escaped one), which the second decode is there for.
 */
function feedHtml(item: ParsedItem, field: 'content' | 'description'): string | null {
    // By namespace: media:content and media:description (an image's caption, Google) share the names.
    const named = (name: string, namespace?: string) =>
        item.element.findElementsWithName(name).find((element) => (namespace ? element.namespace === namespace : typeof element.namespace !== 'string'));
    const rss = field === 'content' ? named('encoded', 'content') : named('description');
    const atom = named(field === 'content' ? 'content' : 'summary');
    const type = atom?.getAttribute('type') ?? 'text';

    if (!rss && type === 'xhtml')
        return xhtmlInside(atom);

    const raw = (rss ?? atom)?.textContent.trim();

    if (!rss && raw && !/^(?:text\/)?html$/.test(type))
        return namedTagsHtml(raw);

    if (!raw || (!/<[a-z!/]/i.test(raw) && /&lt;[a-z!/]/i.test(raw)))
        return null;

    return raw;
}

/**
 * Whether an item's content is the whole article rather than a preview: not a short teaser sent with no description,
 * not ending in a "read more" link or a cut, and either longer than the description or long on its own.
 *
 * @param contentText - The content as text.
 * @param descriptionText - The description as text ('' when it says nothing).
 * @param contentHtml - The item's sanitized HTML, to find a "read more" link at its end.
 * @param url - The item's page.
 * @returns True for the full article.
 */
function isFullContent(contentText: string, descriptionText: string, contentHtml: string, url: string | null): boolean {
    const length = contentText.length;

    return (
        (descriptionText !== '' || length >= PREVIEW_MAX_TEXT) &&
        !endsWithReadMoreLink(contentHtml, url) &&
        !ENDS_CUT.test(contentText) &&
        (length > descriptionText.length * FULL_CONTENT_RATIO || length >= FULL_MIN_TEXT)
    );
}

/**
 * Follows a feed's own pattern for borderline items: in a feed that sends previews, an item that only looks full
 * (a little longer than the previews) is a preview too. Only full turns into preview: a preview shown as the whole
 * article hides the "read the rest" link, while the reverse only adds one.
 *
 * @param items - One fetch's items.
 * @returns The items, a borderline full one marked a preview.
 */
function settleFlags(items: NormalizedItem[]): NormalizedItem[] {
    const previewTexts = items.filter((item) => !item.hasFullContent).map((item) => htmlToText(item.contentHtml));
    const previewLengths = previewTexts.map((text) => text.length);

    // A feed that marks every preview's cut ("…") says an item without the mark is whole (Mongabay's short articles).
    if (items.length < PREVIEW_FEED_MIN_ITEMS || previewLengths.length < items.length * PREVIEW_FEED_SHARE || previewTexts.every((text) => ENDS_CUT.test(text)))
        return items;

    const sorted = previewLengths.sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;

    const looksFull = (item: NormalizedItem) => htmlToText(item.contentHtml).length >= median * PREVIEW_FEED_FULL_FACTOR;

    return items.map((item) => (item.hasFullContent && !looksFull(item) ? { ...item, hasFullContent: false } : item));
}

// Of 1,865 real items, the one with the most elements has 127.
const ITEM_ELEMENTS_MAX = 500;

/**
 * Whether an item has more elements than feed-parser can look for media in: it compares each with all the others, so
 * 4,000 of them take 16 seconds.
 *
 * @param item - The parsed item.
 * @returns True past 500, counting those in its media groups.
 */
function hasTooManyElements(item: ParsedItem): boolean {
    const { children } = item.element;
    const grouped = children.reduce((count, child) => (typeof child !== 'string' && child.name === 'group' ? count + child.children.length : count), 0);

    return children.length + grouped > ITEM_ELEMENTS_MAX;
}

/**
 * The item's image: the feed's own image, then its first media image, then the first image in its content. An item with
 * too many elements to look through ({@link hasTooManyElements}) only has the last.
 *
 * @param item - The parsed item.
 * @param contentHtml - The item's sanitized HTML.
 * @param linkBase - The URL relative image addresses resolve against.
 * @returns The image's absolute URL, or null.
 */
function itemImageUrl(item: ParsedItem, contentHtml: string, linkBase: string | undefined): string | null {
    // Decoded: in HTML, the "&" of an address is written "&amp;".
    const firstContentImage = decode(contentHtml.match(/<img\b[^>]*\bsrc="([^"]+)"/i)?.[1]);

    if (hasTooManyElements(item))
        return resolveUrl(firstContentImage, linkBase);

    return (
        resolveUrl(item.image?.url, linkBase) ??
        resolveUrl(item.mediaImages[0]?.url, linkBase) ??
        resolveUrl(item.mediaImages[0]?.image, linkBase) ??
        resolveUrl(firstContentImage, linkBase)
    );
}

/**
 * Sort order for items: newest first; undated items go last and keep their feed order (the sort is stable).
 *
 * @param a - One item.
 * @param b - Another item.
 * @returns Negative when `a` goes first, positive when `b` does, 0 to keep their order.
 */
function byNewestFirst(a: NormalizedItem, b: NormalizedItem): number {
    if (a.publishedAt && b.publishedAt)
        return b.publishedAt.localeCompare(a.publishedAt);

    if (a.publishedAt)
        return -1;

    if (b.publishedAt)
        return 1;

    return 0;
}

/**
 * Which feed standard the document uses.
 *
 * @param feed - The parsed feed.
 * @param xml - The feed's XML, to spot RSS 1.0's root element.
 * @returns 'atom', 'rss1' (the older RDF-based RSS 1.0) or 'rss2'.
 */
function detectFormat(feed: ParsedFeed, xml: string): FeedFormat {
    if (feed.meta.type === 'atom')
        return 'atom';

    if (feed.meta.version?.startsWith('1') || isRdf(xml))
        return 'rss1';

    return 'rss2';
}

/**
 * One message per kind of problem found while reading a feed.
 *
 * @param found - What was skipped, cut or missing.
 * @returns The warnings, in a fixed order; empty when the feed was clean.
 */
function buildWarnings(found: FeedProblems): string[] {
    const warnings: string[] = [];

    if (found.itemLimitHit)
        warnings.push(`The feed has more than ${MAX_ITEMS} items; only ${MAX_ITEMS} were read`);

    if (found.sizeLimitAfter !== null)
        warnings.push(`The feed is over the size limit; only its first ${found.sizeLimitAfter} items were read`);

    if (found.missingDates)
        warnings.push(`${found.missingDates} item(s) have no usable date`);

    if (found.duplicates)
        warnings.push(`${found.duplicates} duplicate item(s) were removed`);

    if (found.dropped)
        warnings.push(`${found.dropped} item(s) could not be read and were skipped`);

    if (found.outOfTimeAfter !== null)
        warnings.push(`The feed takes too long to read; only its first ${found.outOfTimeAfter} items were read`);

    if (found.noItems)
        warnings.push('The feed has no items');

    if (found.truncated)
        warnings.push('The feed XML is malformed; it was parsed partially');

    return warnings;
}

/**
 * An item's id for storing: the feed's own when short enough, otherwise a stable hash.
 *
 * @param ownId - The item's guid, else its link.
 * @param fallbackKey - What to hash when the item has neither.
 * @returns The own id when it's at most 512 characters, else a hash of it (or of `fallbackKey`).
 */
function itemId(ownId: string | null | undefined, fallbackKey: string): string {
    if (!ownId)
        return hashedId(fallbackKey);

    return ownId.length <= ID_MAX ? ownId : hashedId(ownId);
}

/**
 * One author line from several names.
 *
 * @param names - The names; blanks are skipped.
 * @returns The names joined with ", " and cut to 200 characters, or null when there are none.
 */
function joinAuthors(names: string[]): string | null {
    return truncate(names.filter(Boolean).join(', '), AUTHOR_MAX) || null;
}

/**
 * The first candidate that parses as a date.
 *
 * @param candidates - Dates as the feed wrote them, or as the parser already read them.
 * @param now - The current time in ms, so dates far in the future are refused.
 * @returns It as an ISO 8601 UTC string, or null when none parses.
 */
function firstDate(candidates: Array<string | Date | null | undefined>, now: number): string | null {
    for (const candidate of candidates) {
        const iso = candidate instanceof Date ? parseFeedDate(candidate.toISOString(), now) : parseFeedDate(candidate, now);

        if (iso)
            return iso;
    }

    return null;
}

/**
 * The text of every child element of an item with one of these tag names, in tag order.
 *
 * @param item - The parsed item.
 * @param tags - Lowercase tag names, e.g. ['pubdate', 'date'].
 * @returns Every `<pubDate>`'s text, then every `<dc:date>`'s, and so on.
 */
function rawText(item: ParsedItem, tags: string[]): string[] {
    const texts: string[] = [];

    for (const tag of tags) {
        for (const element of item.element.findElementsWithName(tag))
            texts.push(element.textContent);
    }

    return texts;
}

/**
 * A stable id from any text (same input, same id), for an item without a usable or short enough guid or link.
 *
 * @param input - The text to hash.
 * @returns "urn:frontpage:" followed by 32 hex characters of its SHA-256.
 */
function hashedId(input: string) {
    return `urn:frontpage:${hash(input)}`;
}

/**
 * A short hash of any text.
 *
 * @param input - The text.
 * @returns 32 hex characters of its SHA-256.
 */
function hash(input: string): string {
    return createHash('sha256').update(input).digest('hex').slice(0, 32);
}
