import { describe, expect, spyOn, test } from 'bun:test';
import type { NormalizedFeed } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { HttpError } from '../../../src/errors';
import { decodeFeed } from '../../../src/lib/feed/decode';
import { MAX_ITEMS, normalizeFeed, withoutTitle } from '../../../src/lib/feed/normalize';
import { limitItems } from '../../../src/lib/feed/raw-xml';
import { curatedFixtures, qualityFixtures, readFixture } from '../../helpers/fixtures';
import { httpErrorThrownBy } from '../../helpers/errors';
import { quickestMs } from '../../helpers/timing';
import { unsafeMarkup } from '../../helpers/unsafe-markup';

const NOW = Date.parse('2026-01-01T00:00:00Z');
const FEED_URL = 'https://odd.example/feed.xml';

// Reads a fixture file, decodes it and normalizes it, as the API would.
function load(path: string, contentType?: string, now = NOW): NormalizedFeed {
    return normalizeFeed(decodeFeed(readFixture(path), contentType), { url: FEED_URL, now });
}

// Asserts `fn` throws an HttpError with this `code`.
function expectHttpError(fn: () => unknown, code: HttpError['code']) {
    expect(httpErrorThrownBy(fn).code).toBe(code);
}

// A real feed's own habit that the normalizer reports as a warning, by fixture slug: what expectCleanFeed lets through.
const FEED_QUIRKS: Record<string, RegExp> = {
    'simon-willison-s-weblog': /duplicate item/,
};

// How many of a feed's items have a date nobody can read, by fixture slug. Sky Sports writes one in "BST", which is two zones.
const UNDATED: Record<string, number> = { 'sky-sports': 1 };

// Asserts a feed is complete and safe: titled items with ids, URLs and valid ISO dates, short summaries, no scripts, newest first.
// `slug` finds what the feed is allowed: a warning (FEED_QUIRKS), undated items (UNDATED).
function expectCleanFeed(feed: NormalizedFeed, slug = '') {
    const undated = UNDATED[slug] ?? 0;
    const quirk = undated > 0 ? /no usable date/ : FEED_QUIRKS[slug];

    expect(feed.items.filter((item) => !item.publishedAt)).toHaveLength(undated);
    expect(feed.title.trim()).not.toBe('');
    expect(['rss2', 'atom', 'rss1']).toContain(feed.format);
    expect(() => new URL(feed.siteUrl)).not.toThrow();
    expect(feed.items.length).toBeGreaterThan(0);
    expect(feed.warnings.filter((warning) => !quirk?.test(warning))).toEqual([]);

    const ids = new Set<string>();

    for (const item of feed.items) {
        // Only an item without an id of its own has a sharedLinkId.
        expect(Object.keys(item).filter((key) => key !== 'sharedLinkId').sort()).toEqual(
            ['author', 'categories', 'contentHtml', 'discussionUrl', 'hasFullContent', 'id', 'imageUrl', 'isLinkOnly', 'publishedAt', 'summary', 'title', 'updatedAt', 'url'].sort(),
        );
        expect(item.id).not.toBe('');
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
        expect(item.title.trim()).not.toBe('');
        // A tag the title names ("Styling <audio>") is its own words; formatting must be gone.
        expect(item.title).not.toMatch(/<\/?(?:a|b|br|em|i|p|span|strong|sub|sup)\b[^>]*>|&[a-z]+;|&#\d+;/i);
        expect(item.url).toMatch(/^https?:\/\//);

        if (item.publishedAt)
            expect(new Date(item.publishedAt).toISOString()).toBe(item.publishedAt);

        expect(item.summary.length).toBeLessThanOrEqual(300);
        // Escaped text like "/<route>.db" is the article's own words; real markup must be gone.
        expect(item.summary).not.toMatch(/<\/?(?:p|div|span|a|img|br|ul|ol|li|h[1-6]|script|style|iframe)\b[^>]*>/i);
        // Real markup only: an article about onclick or JavaScript: may say so in its text and code samples.
        expect(unsafeMarkup(item.contentHtml)).toEqual([]);
        expect(Array.isArray(item.categories)).toBe(true);
    }

    const dates = feed.items.flatMap((item) => item.publishedAt ?? []);

    expect([...dates].sort().reverse()).toEqual(dates);
}

// Feeds the snapshot couldn't save (they answered 429), so they have no fixture.
const UNFETCHED = ['Phys.org', 'Medical Xpress'];

describe('unsafeMarkup (the clean-feed check)', () => {
    test.each([
        ['a leading space', '<a href=" javascript:alert(1)">x</a>'],
        ['a tab inside the scheme', '<a href="java\tscript:alert(1)">x</a>'],
        ['formaction', '<button formaction="javascript:alert(1)">x</button>'],
        ['srcset', '<img srcset="javascript:alert(1) 1x">'],
        ['<svg/onload>', '<svg/onload=alert(1)>'],
        ['onclick after a > inside a quoted value', '<a title="a>b" onclick="x()">y</a>'],
        ['a script element', '<script>alert(1)</script>'],
    ])('catches %s', (_name, html) => {
        expect(unsafeMarkup(html)).not.toEqual([]);
    });

    test.each([
        ['prose about onclick', '<p>Use onclick="go()" sparingly, or javascript: links.</p>'],
        ['escaped code text', '<pre><code>&lt;a href="javascript:void(0)" onclick="x()"&gt;go&lt;/a&gt;</code></pre>'],
        ['an ordinary link', '<a href="https://example.com/a?x=1">x</a>'],
    ])('passes %s', (_name, html) => {
        expect(unsafeMarkup(html)).toEqual([]);
    });
});

describe('curated feeds', () => {
    test('every catalogue feed that could be fetched has a fixture', () => {
        const catalogueTitles = CATALOGUE.flatMap((category) => category.feeds.map((feed) => feed.title));

        expect(curatedFixtures.map((fixture) => fixture.title).sort()).toEqual(catalogueTitles.filter((title) => !UNFETCHED.includes(title)).sort());
    });

    test.each(curatedFixtures.map((fixture) => [fixture.title, fixture] as const))('%s normalizes cleanly', (_title, fixture) => {
        const xml = decodeFeed(readFixture(`curated/${fixture.file}`), fixture.contentType);
        const feed = normalizeFeed(xml, { url: fixture.feedUrl });

        expectCleanFeed(feed, fixture.slug);
        expect(feed.url).toBe(fixture.feedUrl);
    });

    test('full-content feeds are told apart from excerpt feeds', () => {
        const smashing = curatedFixtures.find((fixture) => fixture.slug === 'smashing-magazine')!;
        const hn = qualityFixtures.find((fixture) => fixture.slug === 'hacker-news-best')!;
        const full = normalizeFeed(decodeFeed(readFixture(`curated/${smashing.file}`)), { url: smashing.feedUrl });
        const excerpt = normalizeFeed(decodeFeed(readFixture(`quality/${hn.file}`)), { url: hn.feedUrl });

        expect(full.items.every((item) => item.hasFullContent)).toBe(true);
        expect(excerpt.items.some((item) => item.hasFullContent)).toBe(false);
    });

    test('an NN/g preview that ends in "Read Full Article" is not the full article', () => {
        const nngroup = qualityFixtures.find((fixture) => fixture.slug === 'nielsen-norman-group')!;
        const feed = normalizeFeed(decodeFeed(readFixture(`quality/${nngroup.file}`)), { url: nngroup.feedUrl });
        const preview = feed.items.find((item) => item.contentHtml.includes('Read Full Article'));

        expect(preview?.hasFullContent).toBe(false);
    });

    test('Atom feeds are detected as Atom', () => {
        const simon = curatedFixtures.find((fixture) => fixture.slug === 'simon-willison-s-weblog')!;

        expect(normalizeFeed(decodeFeed(readFixture(`curated/${simon.file}`)), { url: simon.feedUrl }).format).toBe('atom');
    });
});

describe('preview content', () => {
    const LONG = `<p>${'A long opening paragraph of the article that goes on. '.repeat(20)}</p>`;
    const isFull = (content: string, link = 'https://e.x/posts/1?utm_source=rss') =>
        normalizeFeed(
            `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title><item><title>Post</title><link>${link}</link><description>Short dek.</description><content:encoded><![CDATA[${content}]]></content:encoded></item></channel></rss>`,
            { url: FEED_URL, now: NOW },
        ).items[0]?.hasFullContent;

    test('long content with no link at the end is the full article', () => {
        expect(isFull(LONG)).toBe(true);
    });

    test.each([
        'Read Full Article',
        'Read the full story at The Verge.',
        'Continue reading…',
        'Keep reading',
        'Read the rest of the story',
        'Continue reading Post',
        'more…',
    ])('content ending in a "%s" link is a preview', (label) => {
        expect(isFull(`${LONG}<a href="https://elsewhere.example/x">${label}</a>`)).toBe(false);
    });

    test("a cut that ends in a link to the item's own page is a preview, query and trailing slash aside", () => {
        expect(isFull(`${LONG}<p>And then it spun…<a href="/posts/1/">Source</a></p>`)).toBe(false);
    });

    test("a link to the item's own page after whole text (an attribution) keeps the full article", () => {
        expect(isFull(`${LONG}<p>This story was originally featured on <a href="/posts/1">Fortune.com</a></p>`)).toBe(true);
    });

    test('a bare "Read more" (Vercel\'s changelog, after whole entries) keeps the full article', () => {
        expect(isFull(`${LONG}<p><a href="/posts/1">Read more</a></p>`)).toBe(true);
    });

    test('a "Comments" link after "Read full article" (Ars Technica) still makes a preview', () => {
        expect(isFull(`${LONG}<p><a href="/posts/1">Read full article</a></p><p><a href="/posts/1#comments">Comments</a></p>`)).toBe(false);
    });

    test('text after the last link means the link is not the end', () => {
        expect(isFull(`${LONG}<p><a href="/posts/1">Read more</a> about this in our guide, which covers it all.</p>`)).toBe(true);
    });

    const flagOf = (inner: string) =>
        normalizeFeed(
            `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title><item><title>Post</title><link>https://e.x/p</link>${inner}</item></channel></rss>`,
            { url: FEED_URL, now: NOW },
        ).items[0]?.hasFullContent;
    const sentences = (count: number) => 'The survey crew counted every tree in the plot again this spring. '.repeat(count);

    test('a short teaser with no description is a preview (Figma)', () => {
        expect(flagOf(`<content:encoded><![CDATA[<p>${'Our new plugin API lets teams ship faster. '.repeat(4)}</p>]]></content:encoded>`)).toBe(false);
    });

    test('a dated dek with no more text and no description is a preview (Nature)', () => {
        expect(
            flagOf(
                '<content:encoded><![CDATA[<p>Nature, Published online: 15 December 2026; <a href="/d">doi:10.1038/d41586-026-01234-5</a></p>Why cells divide when they do.]]></content:encoded>',
            ),
        ).toBe(false);
    });

    test('a short complete post is the full article: longer than its description, or 300+ characters with none', () => {
        const post = `<p>${sentences(5)}</p><ul><li>Fixed the sync bug.</li></ul>`;

        expect(flagOf(`<description>Release notes.</description><content:encoded><![CDATA[${post}]]></content:encoded>`)).toBe(true);
        expect(flagOf(`<content:encoded><![CDATA[${post}]]></content:encoded>`)).toBe(true);
    });

    test('text the feed cut off, then a "originally published" line, is a preview (Mongabay)', () => {
        expect(
            flagOf(
                `<description>Short dek.</description><content:encoded><![CDATA[<p>${sentences(26)}Officials canceled a few…</p><p>This article was originally published on Mongabay</p>]]></content:encoded>`,
            ),
        ).toBe(false);
    });

    test('a long article sent as both description and content is the full article (A List Apart)', () => {
        const article = `<p>${sentences(76)}</p>`;

        expect(flagOf(`<description><![CDATA[${article}]]></description><content:encoded><![CDATA[${article}]]></content:encoded>`)).toBe(true);
    });

    test('a long article sent only as its description is the full article (A List Apart, Fast Company)', () => {
        expect(flagOf(`<description><![CDATA[<p>${sentences(76)}</p>]]></description>`)).toBe(true);
    });

    test('a description sent alone stays a preview when short, cut by the feed, or ending in a "read more" link', () => {
        expect(flagOf(`<description><![CDATA[<p>${sentences(20)}</p>]]></description>`)).toBe(false);
        expect(flagOf(`<description><![CDATA[<p>${sentences(40)}Officials canceled a few…</p>]]></description>`)).toBe(false);
        expect(flagOf(`<description><![CDATA[<p>${sentences(40)}</p><p><a href="https://e.x/p">Continue reading…</a></p>]]></description>`)).toBe(false);
    });

    test('a link to a part of the page (comments) or another page keeps the full article', () => {
        expect(isFull(`${LONG}…<a href="/posts/1#comments">3 comments</a>`)).toBe(true);
        expect(isFull(`${LONG}<a href="https://e.x/">Our blog</a>`)).toBe(true);
    });
});

describe('escaped markup', () => {
    const RSS = (content: string) =>
        `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title><item><title>Post</title><link>https://e.x/p</link><content:encoded>${content}</content:encoded></item></channel></rss>`;
    const contentOf = (xml: string) => normalizeFeed(xml, { url: FEED_URL, now: NOW }).items[0]?.contentHtml;

    test('keeps "&lt;div&gt;" inside <code> as text (RSS CDATA)', () => {
        expect(contentOf(RSS('<![CDATA[<p>a <code>&lt;div&gt;</code> b</p>]]>'))).toContain('<code>&lt;div&gt;</code>');
    });

    test('keeps it in entity-escaped content:encoded', () => {
        expect(contentOf(RSS('&lt;p&gt;a &lt;code&gt;&amp;lt;div&amp;gt;&lt;/code&gt; b&lt;/p&gt;'))).toContain('<code>&lt;div&gt;</code>');
    });

    test('keeps it in Atom <content type="html">', () => {
        const atom =
            '<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title><entry><title>Post</title><id>urn:1</id><link href="https://e.x/p"/><updated>2025-01-01T00:00:00Z</updated><content type="html"><![CDATA[<p>a <code>&lt;div&gt;</code> b</p>]]></content></entry></feed>';

        expect(contentOf(atom)).toContain('<code>&lt;div&gt;</code>');
    });

    // An Atom entry with this XML in it.
    const atomItem = (parts: string) =>
        normalizeFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title><entry><title>Post</title><id>urn:1</id><link href="https://e.x/p"/>${parts}</entry></feed>`, { url: FEED_URL, now: NOW }).items[0]!;

    test('keeps it in Atom <content type="xhtml">, whose markup is not escaped, with its spaces, attributes and line breaks', () => {
        const div = '<div xmlns="http://www.w3.org/1999/xhtml"><p>Write <code>&lt;div&gt;</code> &amp; <b>go</b> on.<br/>Next</p><pre>if (a &lt; b) {\n  return "&lt;p&gt;";\n}</pre><img src="/a.png?x=1&amp;y=2" alt="A &quot;b&quot;"/></div>';
        const { contentHtml, imageUrl } = atomItem(`<content type="xhtml">${div}</content>`);

        expect(contentHtml).toContain('<p>Write <code>&lt;div&gt;</code> &amp; <b>go</b> on.<br />Next</p><pre>if (a &lt; b) {\n  return "&lt;p&gt;";\n}</pre>');
        expect(contentHtml).toContain('alt="A &quot;b&quot;"');
        expect(imageUrl).toBe('https://e.x/a.png?x=1&y=2');
    });

    test('reads XHTML with a prefix, and a summary in it', () => {
        const prefixed = '<x:div xmlns:x="http://www.w3.org/1999/xhtml"><x:p>The <x:code>&lt;p&gt;</x:code> tag.</x:p></x:div>';

        expect(atomItem(`<content type="xhtml">${prefixed}</content>`).contentHtml).toBe('<p>The <code>&lt;p&gt;</code> tag.</p>');
        expect(atomItem(`<summary type="xhtml">${prefixed}</summary>`).summary).toBe('The <p> tag.');
    });

    test.each([['no type', ''], ['type="text"', ' type="text"']])('an Atom summary with %s is text: a tag it names stays', (_label, type) => {
        const item = atomItem(`<summary${type}>How the &lt;video&gt; tag works, and why you should use it today.</summary>`);

        expect(item.summary).toBe('How the <video> tag works, and why you should use it today.');
        expect(item.contentHtml).toBe('How the &lt;video&gt; tag works, and why you should use it today.');
    });

    test('an Atom summary without a type that is HTML all the same is read as HTML', () => {
        expect(atomItem('<summary>&lt;p&gt;Two &lt;em&gt;words&lt;/em&gt;.&lt;/p&gt;</summary>').contentHtml).toBe('<p>Two <em>words</em>.</p>');
        expect(atomItem('<summary>One.&lt;br&gt;Two.</summary>').contentHtml).toBe('One.<br />Two.');
        // HTML lets a paragraph go without its end tag.
        expect(atomItem('<summary>&lt;p&gt;One.&lt;p&gt;Two.</summary>').contentHtml).toBe('<p>One.</p><p>Two.</p>');
    });
});

describe('titles', () => {
    const titleOf = (title: string) => normalizeFeed(`<rss version="2.0"><channel><title>t</title><item><title>${title}</title><link>https://e.x/p</link></item></channel></rss>`, { url: FEED_URL, now: NOW }).items[0]?.title;

    test.each([
        ['tags it names', 'Styling &#060;audio&gt; and &lt;video&gt; with CSS', 'Styling <audio> and <video> with CSS'],
        ['a formatting tag it names', 'When to use the &lt;strong&gt; tag', 'When to use the <strong> tag'],
        ['a tag whose text is never shown', 'The &lt;script&gt; element, explained', 'The <script> element, explained'],
        ['a component and a type', '&lt;Suspense /&gt; and Map&lt;string, number&gt;', '<Suspense /> and Map<string, number>'],
        ['the same in CDATA', '<![CDATA[The <dialog> element]]>', 'The <dialog> element'],
    ])('keeps %s', (_what, title, expected) => {
        expect(titleOf(title)).toBe(expected);
    });

    test.each([
        ['formatting', '&lt;em&gt;Science&lt;/em&gt;’s CO&lt;sub&gt;2&lt;/sub&gt; record', 'Science’s CO2 record'],
        ['formatting that lost its end, as in a title cut short', 'Review: &lt;em&gt;The Long Way to a Small…', 'Review: The Long Way to a Small…'],
        ['a line break', 'One&lt;br&gt;Two', 'One Two'],
        ['a tag with attributes', '&lt;span class="x"&gt;Hello&lt;/span&gt; &lt;img src=x onerror=alert(1)&gt;there', 'Hello there'],
        ['a script', '&lt;script&gt;alert(1)&lt;/script&gt;Hello', 'Hello'],
    ])('drops %s', (_what, title, expected) => {
        expect(titleOf(title)).toBe(expected);
    });

    test('the feed\'s own title follows the same rule', () => {
        expect(normalizeFeed('<rss version="2.0"><channel><title>All about &lt;canvas&gt;</title><item><title>a</title></item></channel></rss>', { url: FEED_URL, now: NOW }).title).toBe('All about <canvas>');
    });
});

describe("a feed's own preview pattern", () => {
    // 300 characters is a teaser: cut by the feed ("…"), or unmarked and sent twice, as content and as description (NPR's
    // decks). Longer items are whole as far as the item alone can tell.
    const text = (length: number, marked: boolean) => `${'Word '.repeat(length / 5).trim()}${length <= 300 && marked ? '…' : '.'}`;
    const flags = (lengths: number[], marked = true) =>
        normalizeFeed(
            `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title>${lengths
                .map(
                    (length, index) =>
                        `<item><title>Post ${index}</title><link>https://e.x/${index}</link><description>${length <= 300 && !marked ? text(length, marked) : 'Short dek.'}</description><content:encoded><![CDATA[<p>${text(length, marked)}</p>]]></content:encoded><pubDate>Mon, ${10 + index} Nov 2026 10:00:00 GMT</pubDate></item>`,
                )
                .join('')}</channel></rss>`,
            { url: FEED_URL, now: NOW },
        )
            .items.sort((a, b) => a.title.localeCompare(b.title))
            .map((item) => item.hasFullContent);

    test('a "full" item barely longer than the previews of a preview feed is a preview too', () => {
        expect(flags([...Array.from({ length: 9 }, () => 300), 700], false)).toEqual(Array.from({ length: 10 }, () => false));
    });

    test('in a feed that marks every preview\'s cut with "…", an item without the mark is whole (Mongabay\'s short articles)', () => {
        expect(flags([...Array.from({ length: 9 }, () => 300), 700])).toEqual([...Array.from({ length: 9 }, () => false), true]);
    });

    test('a feed that mixes full articles and previews is left alone', () => {
        const lengths = [...Array.from({ length: 5 }, () => 2_000), ...Array.from({ length: 5 }, () => 300)];

        expect(flags(lengths)).toEqual(lengths.map((length) => length > 300));
    });

    test('a feed of four items is left alone', () => {
        expect(flags([300, 300, 300, 700])).toEqual([false, false, false, true]);
    });

    test('a clearly full article in a preview feed stays full', () => {
        expect(flags([...Array.from({ length: 9 }, () => 300), 6_000])).toEqual([...Array.from({ length: 9 }, () => false), true]);
    });
});

describe('choosing the summary', () => {
    const item = (inner: string) =>
        normalizeFeed(
            `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>t</title><item><title>Advancing frontier cyber defense with Gemini Titanium</title><link>https://e.x/p</link>${inner}</item></channel></rss>`,
            { url: FEED_URL, now: NOW },
        ).items[0]!;

    test('reads <description>, not the image caption in <media:description> before it (Google)', () => {
        expect(
            item(
                '<media:description>Gemini Titanium logo on a metallic blue background</media:description><description>Gemini Titanium is our frontier cybersecurity model.</description>',
            ).summary,
        ).toBe('Gemini Titanium is our frontier cybersecurity model.');
    });

    test('a description that only repeats the title gives way to the content', () => {
        expect(
            item(
                '<description>Advancing frontier cyber defense with Gemini Titanium</description><content:encoded><![CDATA[<p>Our new model finds bugs before attackers do.</p>]]></content:encoded>',
            ).summary,
        ).toBe('Our new model finds bugs before attackers do.');
    });

    test('a call to action ("See what\'s new.") gives way to the content', () => {
        expect(
            item(
                "<description>See what's new.</description><content:encoded><![CDATA[<p>Our new model finds bugs before attackers do.</p>]]></content:encoded>",
            ).summary,
        ).toBe('Our new model finds bugs before attackers do.');
    });

    test('a title copy with no content leaves no summary', () => {
        expect(item('<description>Advancing frontier cyber defense with Gemini Titanium</description>').summary).toBe('');
    });

    test('a two-word stub gives way to the content', () => {
        expect(
            item('<description>New post</description><content:encoded><![CDATA[<p>Our new model finds bugs before attackers do.</p>]]></content:encoded>')
                .summary,
        ).toBe('Our new model finds bugs before attackers do.');
    });

    test('a real description is kept', () => {
        expect(
            item('<description>A short real dek about the model.</description><content:encoded><![CDATA[<p>Other words.</p>]]></content:encoded>').summary,
        ).toBe('A short real dek about the model.');
    });
});

describe('items with nothing to read, and their discussion', () => {
    const item = (inner: string, link = 'https://www.cockroachlabs.com/blog/v26') =>
        normalizeFeed(
            `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:slash="http://purl.org/rss/1.0/modules/slash/"><channel><title>t</title><link>https://news.ycombinator.com/</link><item><title>New versions of CockroachDB</title><link>${link}</link>${inner}</item></channel></rss>`,
            { url: FEED_URL, now: NOW },
        ).items[0]!;

    test('a lone "Comments" link (Hacker News) is link-only', () => {
        expect(item('<description><![CDATA[<a href="https://news.ycombinator.com/item?id=1">Comments</a>]]></description>').isLinkOnly).toBe(true);
    });

    test('a title with no body is link-only', () => {
        expect(item('').isLinkOnly).toBe(true);
    });

    test('an article is not', () => {
        expect(item('<description><![CDATA[<p>CockroachDB 26.1 adds vector indexes.</p>]]></description>').isLinkOnly).toBe(false);
    });

    test("a photo story's words from its description open the body, before the pictures (The Atlantic)", () => {
        const story = item(
            '<description>Scenes from the week.</description><content:encoded><![CDATA[<figure><img src="https://e.x/a.jpg" alt="A procession"><figcaption>Candles in Edinburgh.</figcaption></figure>]]></content:encoded>',
        );

        expect(story.contentHtml).toStartWith('<p>Scenes from the week.</p><figure>');
        expect(story.isLinkOnly).toBe(false);
        expect(story.hasFullContent).toBe(false);
    });

    test("a photo story's description brings only its words: its picture is already in the content", () => {
        const story = item(
            '<description><![CDATA[<img src="https://e.x/a.jpg"> Scenes from the week.]]></description><content:encoded><![CDATA[<img src="https://e.x/a.jpg" alt="A procession">]]></content:encoded>',
        );

        expect(story.contentHtml.match(/<img\b/g)).toHaveLength(1);
        expect(story.contentHtml).toStartWith('<p>Scenes from the week.</p>');
    });

    test.each([
        ['on one line', 'Candles in Edinburgh.'],
        ['wrapped across lines', 'Candles in\n  Edinburgh.'],
        ['without its full stop', 'Candles in Edinburgh'],
    ])('a description that repeats the caption (%s) is not put in front again', (_name, caption) => {
        const story = item(
            `<description>Candles in Edinburgh.</description><content:encoded><![CDATA[<figure><img src="https://e.x/a.jpg" alt="A procession"><figcaption>${caption}</figcaption></figure>]]></content:encoded>`,
        );

        expect(story.contentHtml).not.toContain('<p>Candles in Edinburgh.</p>');
    });

    test("an empty video box (Sportsnet) stays empty: its description isn't an article", () => {
        const video = item(
            '<description>The panel on the Raptors.</description><content:encoded><![CDATA[<div id="video_container-1"></div>]]></content:encoded>',
        );

        expect(video.isLinkOnly).toBe(true);
        expect(video.summary).toBe('The panel on the Raptors.');
    });

    test('<comments> on another site is the discussion', () => {
        expect(item('<comments>https://news.ycombinator.com/item?id=1</comments>').discussionUrl).toBe('https://news.ycombinator.com/item?id=1');
    });

    test.each([
        ["(WordPress's #comments)", 'https://www.cockroachlabs.com/blog/v26#comments'],
        ['without www.', 'https://cockroachlabs.com/blog/v26'],
    ])("<comments> on the article's own site %s is not", (_name, comments) => {
        expect(item(`<comments>${comments}</comments>`).discussionUrl).toBeNull();
    });

    test.each([
        ['#comments', 'https://feeds.example/~r/blog/v26#comments'],
        ['#respond', 'https://feeds.example/~r/blog/v26#respond'],
    ])("a %s link on another site (a feed proxy) is the post's own comments, not a discussion", (_name, comments) => {
        expect(item(`<comments>${comments}</comments>`).discussionUrl).toBeNull();
    });

    test("a relative <comments> on an item with no link is on the feed's own site", () => {
        expect(item('<comments>/?p=12#comments</comments>', '').discussionUrl).toBeNull();
    });

    test.each([
        ['javascript:', 'javascript:alert(1)'],
        ['a name and password before the host', 'https://news.ycombinator.com@evil.example/item?id=1'],
        ['an empty element', ''],
        ['no element', null],
    ])('%s gives no discussion', (_name, value) => {
        expect(item(value === null ? '' : `<comments>${value}</comments>`).discussionUrl).toBeNull();
    });

    test("slash:comments (a count, in another namespace) isn't read as the link", () => {
        expect(item('<slash:comments>12</slash:comments>').discussionUrl).toBeNull();
    });

    test("an item with no link of its own keeps a discussion on another site than the feed's", () => {
        expect(item('<comments>https://www.reddit.com/r/db/comments/1</comments>', '').discussionUrl).toBe('https://www.reddit.com/r/db/comments/1');
    });
});

describe('broken and odd feeds', () => {
    test('malformed XML is parsed partially with a warning', () => {
        const feed = load('odd/malformed-unclosed.xml');

        expect(feed.title).toBe('Half a Feed');
        expect(feed.items[0]?.title).toBe('First post survives');
        expect(feed.items[0]?.publishedAt).toBe('2025-06-10T09:00:00.000Z');
        expect(feed.warnings.join(' ')).toContain('parsed partially');
    });

    test('an HTML page is rejected as not_a_feed', () => {
        expectHttpError(() => load('odd/not-a-feed.html'), 'not_a_feed');
    });

    test('non-feed XML is rejected as not_a_feed', () => {
        expectHttpError(() => load('odd/not-a-feed.xml'), 'not_a_feed');
    });

    test('an empty body is rejected as not_a_feed', () => {
        expectHttpError(() => normalizeFeed('   ', { url: FEED_URL }), 'not_a_feed');
    });

    test('an empty channel yields a titled feed with no items', () => {
        const feed = load('odd/empty-channel.xml');

        expect(feed.title).toBe('odd.example');
        expect(feed.siteUrl).toBe('https://odd.example/');
        expect(feed.items).toEqual([]);
        expect(feed.warnings).toContain('The feed has no items');
    });

    test('a title written twice over keeps one copy; a name that only repeats a word stays whole', () => {
        const titleOf = (title: string) =>
            normalizeFeed(`<rss version="2.0"><channel><title>${title}</title><link>https://odd.example/</link></channel></rss>`, { url: FEED_URL, now: NOW })
                .title;

        expect(titleOf('Design MilkDesign Milk')).toBe('Design Milk');
        expect(titleOf('BonBon')).toBe('BonBon');
        expect(titleOf('Design Milk')).toBe('Design Milk');
    });

    test('RSS 1.0 / RDF is supported', () => {
        const feed = load('odd/rss1-rdf.xml');

        expect(feed.format).toBe('rss1');
        expect(feed.language).toBe('en');
        expect(feed.items.map((item) => item.title)).toEqual(['RDF item B', 'RDF item A']);
        expect(feed.items[1]).toMatchObject({ author: 'Ada Lovelace', publishedAt: '2025-03-01T11:00:00.000Z' });
    });

    test('Atom entries without dates keep null dates and a warning', () => {
        const feed = load('odd/atom-no-dates.xml');

        expect(feed.format).toBe('atom');
        expect(feed.title).toBe('Atom & No Dates');
        expect(feed.items.every((item) => item.publishedAt === null)).toBe(true);
        expect(feed.items[1]?.contentHtml).toBe('<p>Escaped <em>HTML</em> content.</p>');
        expect(feed.warnings).toContain('2 item(s) have no usable date');
    });

    test('RFC 822 / ISO variants are normalized; anything else becomes null', () => {
        const feed = load('odd/weird-dates.xml');
        const byKey = Object.fromEntries(feed.items.map((item) => [item.url!.split('/').pop(), item.publishedAt]));

        for (const key of ['rfc822', 'named-tz', 'no-seconds', 'no-dayname', 'wrong-dayname', 'two-digit-year', 'iso-no-zone', 'iso-offset', 'full-month'])
            expect(byKey[key]).toBe('2024-10-02T15:00:00.000Z');

        for (const key of ['month-first', 'garbage', 'impossible'])
            expect(byKey[key]).toBeNull();

        expect(feed.items.slice(-3).map((item) => item.title)).toEqual(['Date month-first', 'Date garbage', 'Date impossible']);
        expect(feed.warnings).toContain('3 item(s) have no usable date');
    });

    test('missing fields are filled in', () => {
        const feed = load('odd/missing-fields.xml');

        expect(feed.title).toBe('odd.example');

        const [fromDescription, empty, titleOnly] = feed.items;

        expect(fromDescription?.title).toStartWith('An item with only a description');
        expect(fromDescription?.title.length).toBeLessThanOrEqual(80);
        expect(empty?.title).toBe('Untitled');
        expect(titleOnly?.title).toBe('Has a title only');

        for (const item of feed.items) {
            expect(item.id).toStartWith('urn:frontpage:');
            expect(item).toMatchObject({ url: null, publishedAt: null, author: null, categories: [] });
        }

        expect(new Set(feed.items.map((item) => item.id)).size).toBe(3);
    });

    test('hostile HTML is sanitized everywhere', () => {
        const feed = load('odd/xss.xml');
        const item = feed.items[0]!;

        expect(feed.title).toBe('Evil Feed');
        expect(item.title).toBe('Hostile item');
        expect(item.url).toBeNull();
        expect(item.contentHtml).not.toMatch(/<script|<style|onclick|onerror|onload|javascript:|<svg|<form|<object/i);
        // An unknown embed is stored sandboxed (the read pass turns it into a link card); the form's action is gone.
        expect(item.contentHtml.match(/evil\.example/g)).toEqual(['evil.example']);
        expect(item.contentHtml).toContain(
            '<iframe src="https://evil.example/frame" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"',
        );
        expect(item.contentHtml).toContain('https://www.youtube.com/embed/abc123');
        expect(item.contentHtml).toContain('<h2>Kept heading</h2>');
        expect(item.summary).not.toContain('alert');
    });

    test('relative links resolve against the item URL', () => {
        const item = load('odd/relative-links.xml').items[0]!;

        expect(item.url).toBe('https://rel.example/blog/relative-post');
        expect(item.contentHtml).toContain('href="https://rel.example/about"');
        expect(item.imageUrl).toBe('https://rel.example/blog/images/pic.png');
    });

    test('double-encoded entities are decoded in text fields', () => {
        const feed = load('odd/double-encoded-entities.xml');

        expect(feed.title).toBe('Tom & Jerry’s Blog');
        expect(feed.items[0]?.title).toBe('Café & Crème – "quoted"');
        expect(feed.items[0]?.summary).toBe('5 < 6 && © 2025');
    });

    test('CDATA, content:encoded, dc:creator, categories and media are mapped', () => {
        const feed = load('odd/cdata-mixed.xml');

        expect(feed.title).toBe('CDATA & Title');
        expect(feed.items[0]).toMatchObject({
            title: 'Full content item',
            author: 'Grace Hopper',
            summary: 'A short excerpt.',
            hasFullContent: true,
            imageUrl: 'https://cdata.example/hero.jpg',
            categories: ['CSS', 'Layout'],
        });
    });

    test('duplicate guids are removed', () => {
        const feed = load('odd/duplicate-guids.xml');

        expect(feed.items.map((item) => item.title)).toEqual(['Newer', 'Original']);
        expect(feed.warnings).toContain('1 duplicate item(s) were removed');
    });

    test('Windows-1252, header-only Latin-1 and BOM feeds decode correctly', () => {
        expect(load('odd/windows-1252.xml').items[0]?.title).toBe('It’s naïve – €5');
        expect(load('odd/iso-8859-1-header-only.xml', 'text/xml; charset=iso-8859-1').items[0]?.title).toBe('Grüße aus München');
        expect(load('odd/bom-utf8.xml').title).toBe('BOM ✓ Feed');
    });

    test('requestedUrl defaults to url and is kept when given', () => {
        const xml = decodeFeed(readFixture('odd/duplicate-guids.xml'));

        expect(normalizeFeed(xml, { url: FEED_URL }).requestedUrl).toBe(FEED_URL);
        expect(normalizeFeed(xml, { url: FEED_URL, requestedUrl: 'http://old.example/rss' }).requestedUrl).toBe('http://old.example/rss');
    });
});

describe('summaries', () => {
    const summaryOf = (item: string) =>
        normalizeFeed(`<rss version="2.0"><channel><title>t</title><item><title>Post</title><link>https://e.x/1</link>${item}</item></channel></rss>`, {
            url: FEED_URL,
            now: NOW,
        }).items[0]?.summary;

    test('a description that is only a link label (Hacker News) gives no summary', () => {
        expect(summaryOf('<description><![CDATA[<a href="https://news.ycombinator.com/item?id=1">Comments</a>]]></description>')).toBe('');
    });

    test('a link-label description falls back to the content', () => {
        const item = '<description><![CDATA[<a href="/c">Comments</a>]]></description><content:encoded><![CDATA[<p>The real article.</p>]]></content:encoded>';

        expect(
            normalizeFeed(
                `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title><item><title>Post</title>${item}</item></channel></rss>`,
                { url: FEED_URL, now: NOW },
            ).items[0]?.summary,
        ).toBe('The real article.');
    });

    test('a short real subtitle is kept', () => {
        expect(summaryOf('<description>Twist. Crank. Repeat.</description>')).toBe('Twist. Crank. Repeat.');
    });

    test('hnrss.org link labels and counts give no summary', () => {
        expect(
            summaryOf(
                '<description><![CDATA[<p>Article URL: <a href="https://e.x/a">https://e.x/a</a></p><p>Points: 4</p><p># Comments: 0</p>]]></description>',
            ),
        ).toBe('');
    });

    test('a summary that only repeats the title gives none, and a leading copy of it is dropped', () => {
        expect(summaryOf('<description>Post</description>')).toBe('Post');
        expect(
            normalizeFeed(
                '<rss version="2.0"><channel><title>t</title><item><title>Correction: the cell paper</title><description>Correction: The cell paper.</description></item></channel></rss>',
                { url: FEED_URL, now: NOW },
            ).items[0]?.summary,
        ).toBe('');
        expect(
            normalizeFeed(
                '<rss version="2.0"><channel><title>t</title><item><title>datasette 1.0a49</title><description>datasette 1.0a49: Fixes a bug in the sandbox.</description></item></channel></rss>',
                { url: FEED_URL, now: NOW },
            ).items[0]?.summary,
        ).toBe('Fixes a bug in the sandbox.');
    });

    test('a description the feed cut mid-word is completed from the content', () => {
        const start =
            'The new phone ships next month with a bigger battery, a brighter screen and a camera that finally handles low light without the smearing and the noise that plagued';
        const item = `<description>${start}</description><content:encoded><![CDATA[<p>Share this story</p><p>${start} the last model. It costs the same.</p>]]></content:encoded>`;

        expect(
            normalizeFeed(
                `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title><item><title>Phone</title>${item}</item></channel></rss>`,
                { url: FEED_URL, now: NOW },
            ).items[0]?.summary,
        ).toBe(`${start} the last model. It costs the same.`);
    });

    test('a cut description with no content to complete it is marked as cut', () => {
        const start =
            'The new phone ships next month with a bigger battery, a brighter screen and a camera that finally handles low light without the smearing and the noise that plagued';

        expect(summaryOf(`<description>${start}</description>`)).toBe(`${start}…`);
    });

    test('a description cut after a quoted title and a comma (Variety) is cut, though it ends in a quote mark', () => {
        const start =
            'Justin Timberlake was caught off guard when he learned what she had written about in her memoir. In the third episode of the Apple TV docuseries about his life, “Timberlake,”';

        expect(summaryOf(`<description>${start}</description>`)).toBe(`${start}…`);
    });

    test('a description that ends a sentence inside its quote marks is whole', () => {
        const whole = 'Justin Timberlake was caught off guard when he learned what she had written about in her memoir, which she called “a story I had to tell after all these years of silence.”';

        expect(summaryOf(`<description>${whole}</description>`)).toBe(whole);
    });

    test('a short dek that ends on a noun, a pronoun or a foreign word is complete', () => {
        expect(summaryOf('<description>The best bets for Wednesday</description>')).toBe('The best bets for Wednesday');
        expect(summaryOf('<description>World War I</description>')).toBe('World War I');
        expect(summaryOf('<description>Game on</description>')).toBe('Game on');
        expect(summaryOf('<description>Die Regierung plant neue Regeln und</description>')).toBe('Die Regierung plant neue Regeln und');
    });

    test("the feed's own boilerplate tail is dropped", () => {
        expect(
            summaryOf('<description>&lt;p&gt;A real summary. [&amp;#8230;]&lt;/p&gt;&lt;p&gt;The post Post appeared first on Blog.&lt;/p&gt;</description>'),
        ).toBe('A real summary.');
    });

    describe("an editor's note in italics that opens the content", () => {
        const NOTE = '<p><em>This first appeared in Lit Hub’s </em>Craft of Writing<em> newsletter—<a href="/n">sign up here</a>.</em></p>';
        const STORY = '<p>In life we are inevitably navigating transitions.</p>';

        test('is left out when the plain-text description repeats it (WordPress)', () => {
            expect(
                summaryOf(
                    `<description>This first appeared in Lit Hub’s Craft of Writing newsletter—sign up here. In life we are inevitably navigating transitions.</description><content:encoded><![CDATA[${NOTE}${STORY}]]></content:encoded>`,
                ),
            ).toBe('In life we are inevitably navigating transitions.');
        });

        test('keeps the description when a notice pattern already drops the note (MIT Technology Review)', () => {
            const note = '<p><em>This is today’s edition of </em><a href="/d"><em>The Download</em></a>,<em> our weekday newsletter about technology.</em></p>';
            const content = `${note}<h3>AI taught robots to think. Now they need to learn to move.</h3><p><em>—Pulkit Agrawal, director of the lab</em></p><p>Today’s robots are great at planning.</p>`;

            expect(
                summaryOf(
                    `<description>This is today’s edition of The Download, our weekday newsletter about technology. AI taught robots to think. Now they need to learn to move.</description><content:encoded><![CDATA[${content}]]></content:encoded>`,
                ),
            ).toBe('AI taught robots to think. Now they need to learn to move.');
        });

        test('is left out after a captioned picture, also when a notice pattern took only its first sentence (The Verge)', () => {
            const content =
                '<figure><img src="/a.jpg" alt=""><figcaption>The new app says my age has ranged. | Photo: The Verge</figcaption></figure><p><em>This is <a href="/o">Optimizer</a>, a weekly newsletter from our senior reviewer. This is the last Optimizer for 2026. Opt in for Optimizer <a href="/n">here</a>.</em></p><p>Last week, a coworker sent me a link to a new health feature.</p>';

            expect(
                summaryOf(
                    `<description>This is Optimizer, a weekly newsletter from our senior reviewer. This is the last Optimizer for 2026. Opt in for Optimizer here. Last week, a coworker sent me a link to a new health feature.</description><content:encoded><![CDATA[${content}]]></content:encoded>`,
                ),
            ).toBe('Last week, a coworker sent me a link to a new health feature.');
        });

        test('leaves a description that says something else alone', () => {
            expect(summaryOf(`<description>A dek of its own.</description><content:encoded><![CDATA[${NOTE}${STORY}]]></content:encoded>`)).toBe('A dek of its own.');
        });
    });

    describe("after Nature's date line", () => {
        const TITLE = 'Descriptor-guided coordination engineering for tandems';
        const DATE_LINE = '<p>Nature, Published online: 17 December 2026; <a href="/d">doi:10.1038/s41586-026-11536-x</a></p>';
        const natureSummary = (content: string) =>
            normalizeFeed(
                `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title><item><title>${TITLE}</title><link>https://e.x/1</link><content:encoded><![CDATA[${content}]]></content:encoded></item></channel></rss>`,
                { url: FEED_URL, now: NOW },
            ).items[0]?.summary;

        test('a summary that is only the title is empty', () => {
            expect(natureSummary(`${DATE_LINE}${TITLE}`)).toBe('');
        });

        test('what follows the title is kept, without the title', () => {
            expect(natureSummary(`${DATE_LINE}${TITLE}. Tandem cells reach 30% efficiency.`)).toBe('Tandem cells reach 30% efficiency.');
        });
    });
});

describe('Medium markup (UX Collective)', () => {
    const feed = load('quality/ux-collective.xml');

    test("no item keeps Medium's tracking pixel", () => {
        expect(feed.items.some((item) => item.contentHtml.includes('medium.com/_/stat'))).toBe(false);
    });

    test('no summary is a "Continue reading on …" line', () => {
        expect(feed.items.map((item) => item.summary).filter((summary) => /Continue reading/.test(summary))).toEqual([]);
    });
});

describe('limits against hostile or huge feeds', () => {
    // An RSS 2.0 document with the given item XML inside its channel.
    const rss = (items: string) => `<rss version="2.0"><channel><title>t</title>${items}</channel></rss>`;
    // An RSS 2.0 document with `n` minimal items, titled t0, t1, t2…
    const rssItems = (count: number) =>
        rss(Array.from({ length: count }, (_, index) => `<item><title>t${index}</title><link>https://e.x/${index}</link></item>`).join(''));

    test('a feed with thousands of items is cut to MAX_ITEMS quickly', () => {
        const started = performance.now();
        const feed = normalizeFeed(rssItems(20_000), { url: FEED_URL, now: NOW });

        expect(performance.now() - started).toBeLessThan(2_000);
        expect(feed.items).toHaveLength(MAX_ITEMS);
        expect(feed.items[0]?.title).toBe('t0');
        expect(feed.warnings).toContain(`The feed has more than ${MAX_ITEMS} items; only ${MAX_ITEMS} were read`);
        expect(feed.warnings.join(' ')).not.toContain('malformed');
    });

    test.each([
        ['self-closing items', rss('<item/>'.repeat(16_000))],
        ['items with a namespace prefix', rss('<r:item><r:title>a</r:title></r:item>'.repeat(8_000)).replace('<rss ', '<rss xmlns:r="http://r.example/" ')],
    ])('%s count towards the limit too', (_shape, xml) => {
        const started = performance.now();
        const feed = normalizeFeed(xml, { url: FEED_URL, now: NOW });

        expect(performance.now() - started).toBeLessThan(2_000);
        expect(feed.warnings.join(' ')).toContain(`more than ${MAX_ITEMS} items`);
    });

    test('a prefixed Atom feed is cut and closed with its own prefix, so its first entries are read', () => {
        const entries = Array.from({ length: MAX_ITEMS + 100 }, (_, index) => `<a:entry><a:id>${index}</a:id><a:title>t${index}</a:title></a:entry>`).join('');
        const feed = normalizeFeed(`<a:feed xmlns:a="http://www.w3.org/2005/Atom"><a:title>Prefixed</a:title>${entries}</a:feed>`, { url: FEED_URL, now: NOW });

        expect(feed.items).toHaveLength(MAX_ITEMS);
        expect(feed.items[0]?.title).toBe('t0');
    });

    // `count` items a day apart, the first one's date first: "p1" is the oldest.
    const oldestFirst = (count: number) =>
        Array.from({ length: count }, (_, index) => `<item><title>p${index + 1}</title><guid>${index + 1}</guid><pubDate>${new Date(Date.UTC(2023, 0, index + 1)).toUTCString()}</pubDate></item>`);

    test('an item inside an item, or in a comment, is not one of the feed\'s', () => {
        const nested = rss('<item><title>a</title><x:list><x:item/><x:item>b</x:item></x:list></item>'.repeat(3));
        const commented = rss(`<!-- <item> -->${oldestFirst(5).join('')}<!-- </item> <item/> -->`);

        expect(limitItems(nested, 3)).toEqual({ xml: nested, limited: false });
        expect(limitItems(commented, 5)).toEqual({ xml: commented, limited: false });
        expect(normalizeFeed(limitItems(commented, 3).xml, { url: FEED_URL, now: NOW }).items.map((item) => item.title)).toEqual(['p5', 'p4', 'p3']);
    });

    test('elements whose name only starts like an item don\'t count', () => {
        const xml = rss('<item><title>a</title></item><itemized/><item-list/>'.repeat(3));

        expect(limitItems(xml, 3)).toEqual({ xml, limited: false });
    });

    test('reading stops when it takes too long, and what was read by then is kept', () => {
        const clock = spyOn(performance, 'now');
        // Each look at the clock is half a second later than the last.
        let looks = 0;

        clock.mockImplementation(() => looks++ * 500);

        try {
            const feed = normalizeFeed(rssItems(20), { url: FEED_URL, now: NOW });

            expect(feed.items.map((item) => item.title)).toEqual(['t0', 't1', 't2', 't3']);
            expect(feed.warnings).toContain('The feed takes too long to read; only its first 4 items were read');
        } finally {
            clock.mockRestore();
        }
    });

    test('a feed whose first item already takes too long is refused, so the other readers aren\'t kept waiting', () => {
        const clock = spyOn(performance, 'now');

        // Each look at the clock is 3 seconds later than the last.
        let looks = 0;

        clock.mockImplementation(() => looks++ * 3_000);

        try {
            expectHttpError(() => normalizeFeed(rssItems(20), { url: FEED_URL, now: NOW }), 'parse_error');
        } finally {
            clock.mockRestore();
        }
    });

    test('an article too deep or too big to read keeps its title and link, and the others stay whole', () => {
        const hostile = `<item><title>Deep</title><link>https://e.x/deep</link><description><![CDATA[${'<div>'.repeat(60_000)}x]]></description></item>`;
        const huge = `<item><title>Huge</title><link>https://e.x/huge</link><description><![CDATA[<p>${'word '.repeat(250_000)}</p>]]></description></item>`;
        const fine = '<item><title>Fine</title><link>https://e.x/fine</link><description><![CDATA[<p>A plain story.</p>]]></description></item>';
        const started = performance.now();
        const { items } = normalizeFeed(rss(hostile + huge + fine), { url: FEED_URL, now: NOW });

        expect(performance.now() - started).toBeLessThan(1_000);
        expect(items.map(({ title, url }) => [title, url])).toEqual([
            ['Deep', 'https://e.x/deep'],
            ['Huge', 'https://e.x/huge'],
            ['Fine', 'https://e.x/fine'],
        ]);
        expect(items.map((item) => item.contentHtml)).toEqual(['', '', '<p>A plain story.</p>']);
        expect(items.map((item) => item.hasFullContent)).toEqual([false, false, expect.any(Boolean)]);
    });

    test('nested HTML in a title, an author, a category or the feed\'s own name can\'t stall it either', () => {
        const deep = `<![CDATA[${'<b>'.repeat(60_000)}x]]>`;
        const started = performance.now();
        const feed = normalizeFeed(`<rss version="2.0"><channel><title>${deep}</title><description>${deep}</description><item><title>${deep}</title><link>https://e.x/1</link><author>${deep}</author><category>${deep}</category></item></channel></rss>`, {
            url: FEED_URL,
            now: NOW,
        });

        expect(performance.now() - started).toBeLessThan(1_000);
        expect(feed.items[0]?.url).toBe('https://e.x/1');
    });

    test('a long feed that lists its oldest items first keeps its newest', () => {
        const feed = normalizeFeed(rss(oldestFirst(MAX_ITEMS + 100).join('')), { url: FEED_URL, now: NOW });

        expect(feed.items).toHaveLength(MAX_ITEMS);
        expect([feed.items[0]?.title, feed.items.at(-1)?.title]).toEqual([`p${MAX_ITEMS + 100}`, 'p101']);
        expect(feed.title).toBe('t');
        expect(feed.warnings).toEqual([`The feed has more than ${MAX_ITEMS} items; only ${MAX_ITEMS} were read`]);
    });

    test('a long feed that lists its newest items first keeps those, also under an old pinned one', () => {
        const [pinned, ...rest] = oldestFirst(MAX_ITEMS + 100);
        const feed = normalizeFeed(rss([pinned, ...rest.reverse()].join('')), { url: FEED_URL, now: NOW });

        expect([feed.items[0]?.title, feed.items.at(-1)?.title]).toEqual([`p${MAX_ITEMS + 100}`, 'p1']);
    });

    test('an article about RSS, with </item> in its text, is never cut in half', () => {
        const xml = rss('<item><title>a</title><description><![CDATA[Close it with </item></item> <item/>]]></description></item>'.repeat(3));

        expect(limitItems(xml, 3)).toEqual({ xml, limited: false });
        expect(normalizeFeed(limitItems(xml, 2).xml, { url: FEED_URL, now: NOW }).warnings.join(' ')).not.toContain('malformed');
    });

    test('feeds at or under the limit are untouched', () => {
        const xml = rssItems(MAX_ITEMS);

        expect(limitItems(xml, MAX_ITEMS)).toEqual({ xml, limited: false });
    });

    test.each([
        ['RSS 2.0', rss('<item>1</item><item>2</item><item>3</item>'), '</channel></rss>'],
        ['Atom', '<feed xmlns="http://www.w3.org/2005/Atom"><entry>1</entry><entry>2</entry><entry>3</entry></feed>', '</feed>'],
        ['RSS 1.0', '<rdf:RDF><channel/><item>1</item><item>2</item><item>3</item></rdf:RDF>', '</rdf:RDF>'],
    ])('limitItems keeps the first items of %s and closes the document', (_format, xml, closing) => {
        const result = limitItems(xml, 2);

        expect(result.limited).toBe(true);
        expect(result.xml).toContain('2</');
        expect(result.xml).not.toContain('>3<');
        expect(result.xml.trim().endsWith(closing)).toBe(true);
    });

    test('oversized fields are capped and overlong ids are hashed', () => {
        const categories = Array.from({ length: 50 }, (_, index) => `<category>${index} ${'c'.repeat(500)}</category>`).join('');
        const feed = normalizeFeed(rss(`<item><title>${'A'.repeat(1e6)}</title><guid>${'g'.repeat(1e6)}</guid>${categories}</item>`), {
            url: FEED_URL,
            now: NOW,
        });
        const item = feed.items[0]!;

        expect(item.title.length).toBeLessThanOrEqual(300);
        expect(item.id).toMatch(/^urn:frontpage:[0-9a-f]{32}$/);
        expect(item.categories).toHaveLength(20);
        expect(item.categories.every((category) => category.length <= 100)).toBe(true);
    });

    test.each([
        ['media:content', '<media:content url="https://e.x/N.jpg" medium="image"/>'],
        ['media:content in a group', '<media:group><media:content url="https://e.x/N.jpg" medium="image"/></media:group>'],
        ['enclosure', '<enclosure url="https://e.x/N.jpg" type="image/jpeg"/>'],
    ])('an item with thousands of %s is read quickly, with the picture of its article', (_tag, part) => {
        const parts = Array.from({ length: 5_000 }, (_, index) => part.replace('N', String(index))).join('');
        const xml = rss(`<item><title>a</title><link>https://e.x/a</link><description><![CDATA[<p>Text</p><img src="/own.jpg">]]></description>${parts}</item>`)
            .replace('<rss ', '<rss xmlns:media="http://search.yahoo.com/mrss/" ');
        const read = () => normalizeFeed(xml, { url: FEED_URL, now: NOW });

        expect(read().items[0]).toMatchObject({ title: 'a', imageUrl: 'https://e.x/own.jpg' });
        expect(quickestMs(read)).toBeLessThan(1_000);
    });

    test('an item with a whole gallery of media keeps its first picture', () => {
        const gallery = Array.from({ length: 120 }, (_, index) => `<media:content url="https://e.x/${index}.jpg" medium="image"/>`).join('');
        const xml = rss(`<item><title>a</title>${gallery}</item>`).replace('<rss ', '<rss xmlns:media="http://search.yahoo.com/mrss/" ');

        expect(normalizeFeed(xml, { url: FEED_URL, now: NOW }).items[0]?.imageUrl).toBe('https://e.x/0.jpg');
    });

    test('a language is kept only when it is as short as one: every article in a list carries it', () => {
        const language = (value: string) => normalizeFeed(rss(`<language>${value}</language><item><title>a</title></item>`), { url: FEED_URL, now: NOW }).language;

        expect(language(' en-US ')).toBe('en-US');
        expect(language('zh-Hant-TW')).toBe('zh-Hant-TW');
        expect(language(`en${'-abcdefgh'.repeat(10)}`)).toBeNull();
    });

    test('hashed ids are stable across fetches', () => {
        const xml = rss(`<item><guid>${'g'.repeat(1_000)}</guid></item>`);

        expect(normalizeFeed(xml, { url: FEED_URL }).items[0]?.id).toBe(normalizeFeed(xml, { url: FEED_URL }).items[0]?.id);
    });
});

describe('an RSS item without a link', () => {
    const urlOf = (fields: string) =>
        normalizeFeed(`<rss version="2.0"><channel><title>t</title><link>https://odd.example/</link><item><title>A</title>${fields}</item></channel></rss>`, { url: FEED_URL, now: NOW }).items[0]!.url;

    test('links to its guid, which is its address unless it says otherwise', () => {
        expect(urlOf('<guid>https://odd.example/post</guid>')).toBe('https://odd.example/post');
        expect(urlOf('<guid isPermaLink="true"> https://odd.example/post </guid><link></link>')).toBe('https://odd.example/post');
    });

    test.each([
        ['one that says it is no address', '<guid isPermaLink="false">https://odd.example/?p=1</guid>'],
        ['an id that isn\'t a web address', '<guid>post-1</guid>'],
        ['a path, which may be anything', '<guid>/post/1</guid>'],
        ['another kind of address', '<guid>tag:odd.example,2025:1</guid>'],
        ['no guid', ''],
    ])('has none with %s', (_what, fields) => {
        expect(urlOf(fields)).toBeNull();
    });

    test('a link of its own wins', () => {
        expect(urlOf('<guid>https://odd.example/guid</guid><link>https://odd.example/link</link>')).toBe('https://odd.example/link');
    });
});

describe('items without a guid or a link', () => {
    // An item with only a title, a date and a text: its id has to be made up from what it has.
    const bareItem = (title: string, text = `About ${title}`) =>
        `<item><title>${title}</title><pubDate>Mon, 01 Dec 2025 09:00:00 GMT</pubDate><description>${text}</description></item>`;
    const bareFeed = (items: string[]) =>
        normalizeFeed(`<rss version="2.0"><channel><title>t</title>${items.join('')}</channel></rss>`, { url: FEED_URL, now: NOW });
    const idsByTitle = (feed: NormalizedFeed) => Object.fromEntries(feed.items.map((item) => [item.title, item.id]));

    test('keep their ids when a newer item is added above them', () => {
        const before = idsByTitle(bareFeed([bareItem('B'), bareItem('A')]));
        const after = idsByTitle(bareFeed([bareItem('C'), bareItem('B'), bareItem('A')]));

        expect(after.A).toBe(before.A!);
        expect(after.B).toBe(before.B!);
    });

    test('exact copies are dropped as duplicates', () => {
        const feed = bareFeed([bareItem('A'), bareItem('A')]);

        expect(feed.items).toHaveLength(1);
        expect(feed.warnings).toContain('1 duplicate item(s) were removed');
    });

    test('items that differ only in their text keep different ids', () => {
        const feed = bareFeed([bareItem('Update', 'The first one'), bareItem('Update', 'The second one')]);

        expect(new Set(feed.items.map((item) => item.id)).size).toBe(2);
    });
});

describe('withoutTitle', () => {
    test('drops a title written in letters outside the basic plane, and only the title', () => {
        expect(withoutTitle('𝐆𝐞𝐦𝐢𝐧𝐢 𝐓𝐢𝐭𝐚𝐧𝐢𝐮𝐦: our new model.', '𝐆𝐞𝐦𝐢𝐧𝐢 𝐓𝐢𝐭𝐚𝐧𝐢𝐮𝐦')).toBe('our new model.');
    });
});
