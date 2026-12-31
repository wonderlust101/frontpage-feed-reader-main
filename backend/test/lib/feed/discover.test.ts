import { describe, expect, test } from 'bun:test';
import { findBodyFeedLinks, findFeedLink, findIconLinks, findImageAlts, findLeadParagraph, findPageDescription } from '../../../src/lib/feed/discover';
import { IMAGE_ALT_MAX } from '../../../src/lib/feed/image-keys';
import { readFixture } from '../../helpers/fixtures';
import { quickestMs } from '../../helpers/timing';

const PAGE = 'https://site.example/blog/';
// 512 KB of open tags, then end tags that match none of them. Read without a limit, it takes 3 to 9 seconds.
const HOSTILE_TAGS = `${'<b>'.repeat((256 * 1024) / 3)}${'</i>'.repeat((256 * 1024) / 4)}`;
const HOSTILE_MAX_MS = 1000;

// A page whose <head> holds `links`.
function page(links: string, body = '') {
    return `<!doctype html><html><head><title>Blog</title>${links}</head><body>${body}</body></html>`;
}

describe('findFeedLink', () => {
    test('a web page that links its feed (fixture) → the feed, made absolute', () => {
        expect(findFeedLink(new TextDecoder().decode(readFixture('odd/not-a-feed.html')), PAGE)).toBe('https://site.example/feed.xml');
    });

    test('relative, absolute and protocol-relative hrefs resolve against the page', () => {
        expect(findFeedLink(page('<link rel="alternate" type="application/rss+xml" href="feed/">'), PAGE)).toBe('https://site.example/blog/feed/');
        expect(findFeedLink(page('<link rel="alternate" type="application/rss+xml" href="https://feeds.example/x">'), PAGE)).toBe('https://feeds.example/x');
        expect(findFeedLink(page('<link rel="alternate" type="application/rss+xml" href="//cdn.example/rss">'), PAGE)).toBe('https://cdn.example/rss');
    });

    test('Atom counts; mixed case, extra rel words and a charset parameter are fine', () => {
        expect(findFeedLink(page('<link rel="alternate" type="application/atom+xml" href="/atom.xml">'), PAGE)).toBe('https://site.example/atom.xml');
        expect(findFeedLink(page('<LINK REL="Alternate Feed" TYPE="Application/RSS+XML; charset=utf-8" HREF="/rss">'), PAGE)).toBe('https://site.example/rss');
    });

    test('several feeds → the first one', () => {
        const links = '<link rel="alternate" type="application/rss+xml" href="/posts.xml"><link rel="alternate" type="application/rss+xml" href="/comments.xml">';

        expect(findFeedLink(page(links), PAGE)).toBe('https://site.example/posts.xml');
    });

    test('<base href> moves where relative links point', () => {
        expect(findFeedLink(page('<base href="https://other.example/a/"><link rel="alternate" type="application/rss+xml" href="rss">'), PAGE)).toBe('https://other.example/a/rss');
    });

    test('other link types, stylesheets and a JSON feed are skipped', () => {
        const links = '<link rel="stylesheet" href="/a.css"><link rel="alternate" hreflang="fr" href="/fr/"><link rel="alternate" type="application/feed+json" href="/feed.json">';

        expect(findFeedLink(page(links), PAGE)).toBeNull();
    });

    test('a javascript: or blank href is skipped and the next feed link is used', () => {
        const links = '<link rel="alternate" type="application/rss+xml" href="javascript:alert(1)"><link rel="alternate" type="application/rss+xml" href=" "><link rel="alternate" type="application/rss+xml" href="/ok.xml">';

        expect(findFeedLink(page(links), PAGE)).toBe('https://site.example/ok.xml');
    });

    test("a hostile page can't hold up the server, and its feed is still found", () => {
        const started = performance.now();

        expect(findFeedLink(`<head><link rel="alternate" type="application/rss+xml" href="/feed">${HOSTILE_TAGS}`, PAGE)).toBe('https://site.example/feed');
        expect(performance.now() - started).toBeLessThan(HOSTILE_MAX_MS);
    });

    test('a page with no feed link, or one only in the body → null', () => {
        expect(findFeedLink(page(''), PAGE)).toBeNull();
        expect(findFeedLink(page('', '<link rel="alternate" type="application/rss+xml" href="/feed.xml">'), PAGE)).toBeNull();
        expect(findFeedLink('<!doctype html><html><body><p>Hi</p></body></html>', PAGE)).toBeNull();
    });
});

describe('findIconLinks', () => {
    test("a hostile page can't hold up the server, and its icon is still found", () => {
        const started = performance.now();

        expect(findIconLinks(`<head><link rel="icon" href="/a.png">${HOSTILE_TAGS}`, PAGE)).toEqual(['https://site.example/a.png']);
        expect(performance.now() - started).toBeLessThan(HOSTILE_MAX_MS);
    });

    // 390 deep the nesting limit never stops it, only the time limit: 0.1 seconds, against 6 to 8 without it.
    test('a page of stray end tags just under the nesting limit is read for a moment only', () => {
        const html = `<head><link rel="icon" href="/a.png">${'<b>'.repeat(390)}${'</i>'.repeat(10 * 1024 * 1024)}`;
        const started = performance.now();

        expect(findIconLinks(html, PAGE)).toEqual(['https://site.example/a.png']);
        expect(performance.now() - started).toBeLessThan(HOSTILE_MAX_MS);
    });

    // One tag, so the page's time limit can't stop it: 128 KB of digits took 9 seconds.
    test("a hostile sizes attribute can't hold up the server", () => {
        const links = `<link rel="icon" sizes="32x32" href="/a.png"><link rel="icon" sizes="${'1'.repeat(128 * 1024)}" href="/b.png">`;
        const started = performance.now();

        expect(findIconLinks(page(links), PAGE)).toEqual(['https://site.example/a.png', 'https://site.example/b.png']);
        expect(performance.now() - started).toBeLessThan(HOSTILE_MAX_MS);
    });

    test('orders by declared size', () => {
        const links = '<link rel="icon" sizes="32x32" href="/a.png"><link rel="icon" sizes="192x192" href="/b.png"><link rel="apple-touch-icon" sizes="180x180" href="/c.png">';

        expect(findIconLinks(page(links), PAGE)).toEqual(['https://site.example/b.png', 'https://site.example/c.png', 'https://site.example/a.png']);
    });

    test('counts an SVG icon as best', () => {
        const links = '<link rel="icon" sizes="192x192" href="/a.png"><link rel="icon" href="/b.svg" type="image/svg+xml"><link rel="icon" sizes="any" href="/c.ico">';

        expect(findIconLinks(page(links), PAGE)).toEqual(['https://site.example/b.svg', 'https://site.example/c.ico', 'https://site.example/a.png']);
    });

    test('an icon without sizes comes after the sized ones', () => {
        const links = '<link rel="icon" href="/t.png"><link rel="icon" sizes="16x16 32X32" href="/a.png">';

        expect(findIconLinks(page(links), PAGE)).toEqual(['https://site.example/a.png', 'https://site.example/t.png']);
    });

    test('an apple-touch-icon without sizes counts as 180 px, the size Apple asks for', () => {
        const icons = ['16x16', '32x32', '192x192', '48x48'].map((size) => `<link rel="icon" sizes="${size}" href="/${size}.png">`).join('');

        for (const rel of ['apple-touch-icon', 'apple-touch-icon-precomposed'])
            expect(findIconLinks(page(`${icons}<link rel="${rel}" href="/t.png">`), PAGE)).toEqual(['https://site.example/192x192.png', 'https://site.example/t.png', 'https://site.example/48x48.png']);
    });

    test('matches rel="shortcut icon"; ignores rel="mask-icon"', () => {
        const links = '<link rel="mask-icon" href="/m.svg"><link rel="Shortcut Icon" href="/favicon.ico">';

        expect(findIconLinks(page(links), PAGE)).toEqual(['https://site.example/favicon.ico']);
    });

    test('resolves against <base href>', () => {
        expect(findIconLinks(page('<base href="https://cdn.example/x/"><link rel="icon" href="i.png">'), PAGE)).toEqual(['https://cdn.example/x/i.png']);
    });

    test('ignores links in the body', () => {
        expect(findIconLinks(page('', '<link rel="icon" href="/b.png">'), PAGE)).toEqual([]);
    });

    test('reads links between </head> and <body>, which browsers put in the head', () => {
        const html = '<html><head><title>Blog</title></head><link rel="icon" href="/late.png"><body><link rel="icon" href="/b.png"></body></html>';

        expect(findIconLinks(html, PAGE)).toEqual(['https://site.example/late.png']);
    });

    test('drops javascript: and data: hrefs, and duplicates', () => {
        const links = '<link rel="icon" href="javascript:alert(1)"><link rel="icon" href="data:image/png;base64,AA"><link rel="icon" href="/a.png"><link rel="icon" href="/a.png">';

        expect(findIconLinks(page(links), PAGE)).toEqual(['https://site.example/a.png']);
    });

    test('returns at most 3', () => {
        const links = [1, 2, 3, 4].map((n) => `<link rel="icon" href="/${n}.png">`).join('');

        expect(findIconLinks(page(links), PAGE)).toHaveLength(3);
    });

    test('returns [] when there are none', () => {
        expect(findIconLinks(page(''), PAGE)).toEqual([]);
    });
});

describe('findBodyFeedLinks', () => {
    test('links whose path ends like a feed, resolved against the page', () => {
        const body = '<a href="/feed/rss/">RSS</a> <a href="https://feeds.example/site.xml">XML</a> <a href="news.rss">News</a> <a href="/atom">Atom</a>';

        expect(findBodyFeedLinks(page('', body), PAGE)).toEqual(['https://site.example/feed/rss/', 'https://feeds.example/site.xml', 'https://site.example/blog/news.rss']);
    });

    test('a link typed as RSS or Atom counts whatever its path', () => {
        expect(findBodyFeedLinks(page('', '<a type="application/atom+xml" href="/subscribe">Follow</a>'), PAGE)).toEqual(['https://site.example/subscribe']);
    });

    test('sitemaps, comment feeds, ordinary pages and repeats are skipped', () => {
        const body = '<a href="/sitemap.xml">Map</a><a href="/comments/feed/">Comments</a><a href="/about">About</a><a href="/rss">RSS</a><a href="/rss#top">RSS again</a>';

        expect(findBodyFeedLinks(page('', body), PAGE)).toEqual(['https://site.example/rss']);
    });

    test('at most 3', () => {
        const body = ['/a.xml', '/b.xml', '/c.xml', '/d.xml'].map((href) => `<a href="${href}">x</a>`).join('');

        expect(findBodyFeedLinks(page('', body), PAGE)).toHaveLength(3);
    });

    test("a hostile page can't hold up the server, and its feed is still found", () => {
        const started = performance.now();

        expect(findBodyFeedLinks(`<body><a href="/feed">RSS</a>${HOSTILE_TAGS}`, PAGE)).toEqual(['https://site.example/feed']);
        expect(performance.now() - started).toBeLessThan(HOSTILE_MAX_MS);
    });

    test('a page with no links → none', () => {
        expect(findBodyFeedLinks(page(''), PAGE)).toEqual([]);
    });
});

describe('findPageDescription', () => {
    const OG = '<meta property="og:description" content="The Open Graph blurb.">';
    const TWITTER = '<meta name="twitter:description" content="The Twitter blurb.">';
    const META = '<meta name="description" content="The plain blurb.">';

    test('a description of nothing but nested tags is not read, in a tag or in JSON-LD', () => {
        // A longer JSON-LD script is skipped as it is; one that says nothing leads to the next.
        const script = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Article', description: '<q>'.repeat(20_000) })}</script>`;
        const pages = [page(`<meta name="description" content="${'<b>'.repeat(80_000)}x">`), page(script.repeat(4))];

        for (const html of pages)
            expect(quickestMs(() => findPageDescription(html))).toBeLessThan(50);
    });

    test('Open Graph first, then Twitter, then the plain description', () => {
        expect(findPageDescription(page(META + TWITTER + OG))).toBe('The Open Graph blurb.');
        expect(findPageDescription(page(META + TWITTER))).toBe('The Twitter blurb.');
        expect(findPageDescription(page(META))).toBe('The plain blurb.');
    });

    test('decodes entities and strips any markup inside the content', () => {
        expect(findPageDescription(page('<meta property="og:description" content="Tom &amp;amp; Jerry &lt;b&gt;bold&lt;/b&gt;">'))).toBe('Tom & Jerry bold');
    });

    test('a blank description counts as none, so the next one is used', () => {
        expect(findPageDescription(page(`<meta property="og:description" content="  ">${META}`))).toBe('The plain blurb.');
    });

    test("a meta tag in the body doesn't count", () => {
        expect(findPageDescription(page('', META))).toBeNull();
    });

    test('a page with none → null', () => {
        expect(findPageDescription(page('<meta name="viewport" content="width=device-width">'))).toBeNull();
    });

    const ld = (json: string) => `<script type="application/ld+json">${json}</script>`;

    test('with no meta description, the JSON-LD description', () => {
        expect(findPageDescription(page('', ld('{"@type":"NewsArticle","description":"A blurb."}')))).toBe('A blurb.');
    });

    test('a description inside @graph', () => {
        expect(findPageDescription(page(ld('{"@graph":[{"@type":"WebSite","name":"Site"},{"@type":"Article","description":"Deep."}]}')))).toBe('Deep.');
    });

    test('broken JSON-LD gives null, not an error', () => {
        expect(findPageDescription(page(ld('{"description": "unterminated')))).toBeNull();
    });

    test('a meta description wins over JSON-LD', () => {
        expect(findPageDescription(page(OG + ld('{"description":"From JSON-LD."}')))).toBe('The Open Graph blurb.');
    });

    test('JSON-LD over 64 KB is skipped, and a megabyte of it stays fast', () => {
        const huge = ld(`{"description":"Too big.","filler":"${'x'.repeat(1_000_000)}"}`);

        expect(findPageDescription(page('', huge))).toBeNull();
        expect(quickestMs(() => findPageDescription(page('', huge)))).toBeLessThan(50);
    });
});

describe('findLeadParagraph', () => {
    const LEAD = 'The lead paragraph says what the article is about, at enough length to stand on its own as a summary.';
    const page = (body: string) => `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`;
    const long = (label: string) => `${label}: ${'filler words that are not the lead '.repeat(4)}`;

    test('finds the first paragraph inside <main>, past the header, a byline and a quote', () => {
        const html = page(`<header><p>${long('Header')}</p></header><main><p>By Jane</p><blockquote><p>${long('Quote')}</p></blockquote><p>${LEAD}</p></main>`);

        expect(findLeadParagraph(html)).toBe(LEAD);
    });

    test('finds it inside <article> when the page has no <main>', () => {
        expect(findLeadParagraph(page(`<div><article><p>${LEAD}</p></article></div>`))).toBe(LEAD);
    });

    test('takes the first match when <main> holds article cards after the lead', () => {
        expect(findLeadParagraph(page(`<main><p>${LEAD}</p><article><p>${long('Card')}</p></article></main>`))).toBe(LEAD);
    });

    test.each([
        ['the page has neither <main> nor <article>', `<div><p>${LEAD}</p></div>`],
        ['every paragraph is in nav, aside, footer, figure or a form', `<main>${['nav', 'aside', 'footer', 'figure', 'form'].map((tag) => `<${tag}><p>${long(tag)}</p></${tag}>`).join('')}</main>`],
        ['the only long paragraph is mostly link text', `<main><p><a href="/a">${long('Link')}</a> and a few words</p></main>`],
        ['no paragraph reaches 80 characters', '<main><p>Posted on 3 December.</p><p>By Jane Doe.</p></main>'],
        ['every paragraph is in noscript, template or dialog', `<main>${['noscript', 'template', 'dialog'].map((tag) => `<${tag}><p>${long(tag)}</p></${tag}>`).join('')}</main>`],
        ['every paragraph is hidden from screen readers', `<main><div aria-hidden="true"><p>${long('Aria')}</p></div></main>`],
    ])('returns null when %s', (_, body) => {
        expect(findLeadParagraph(page(body))).toBeNull();
    });

    test('leaves out script and style text inside the paragraph', () => {
        expect(findLeadParagraph(page(`<main><p>${LEAD}<script>var x = "y";</script><style>.x { color: red }</style></p></main>`))).toBe(LEAD);
    });

    test('takes a paragraph after a hidden one', () => {
        expect(findLeadParagraph(page(`<main><div aria-hidden="true"><p>${long('Hidden')}</p></div><p>${LEAD}</p></main>`))).toBe(LEAD);
    });

    // React's streamed rendering sends the article in a hidden <div> that a script then shows.
    test('reads an article sent inside <div hidden> (Sportsnet)', () => {
        expect(findLeadParagraph(page(`<div hidden id="S:0"><section><article><p>${LEAD}</p></article></section></div>`))).toBe(LEAD);
    });

    test('puts a space where a <br> splits the paragraph', () => {
        expect(findLeadParagraph(page(`<main><p>${LEAD}<br>And a second line.</p></main>`))).toBe(`${LEAD} And a second line.`);
    });

    test('decodes entities and collapses spacing', () => {
        expect(findLeadParagraph(page(`<main><p>Tom &amp; Jerry   ${LEAD}</p></main>`))).toBe(`Tom & Jerry ${LEAD}`);
    });

    test('reads 256 KB of nested <div> quickly', () => {
        const nested = '<div>'.repeat((256 * 1024) / 5);

        expect(quickestMs(() => findLeadParagraph(nested))).toBeLessThan(20);
        expect(quickestMs(() => findPageDescription(`<body>${nested}`))).toBeLessThan(20);
        expect(quickestMs(() => findPageDescription(nested))).toBeLessThan(20);
    });

    // Just under the depth limit every tag costs a search of 399 open elements, and stray end tags call no handler. Reading
    // stops after 10 ms; without that, these took 130 and 231 ms.
    test('reads 256 KB of stray end tags 399 elements deep quickly', () => {
        const stray = `${'<div>'.repeat(399)}${'</p>'.repeat((256 * 1024) / 4)}`;

        expect(quickestMs(() => findLeadParagraph(stray))).toBeLessThan(60);
        expect(quickestMs(() => findPageDescription(stray))).toBeLessThan(60);
    });
});

describe('findImageAlts', () => {
    const want = (...keys: string[]) => new Set(keys);

    test('finds the alt of a wanted picture shown at another size', () => {
        expect(findImageAlts('<img src="/up/chart-300x200.png" alt="Sales by year">', want('chart'))).toEqual(new Map([['chart', 'Sales by year']]));
    });

    test('reads lazy-loading attributes and srcset', () => {
        const page = '<img src="data:image/gif;base64,R0lG" data-src="/up/a.png" alt="A"><img srcset="/up/b-640x480.png 640w, /up/b.png 1280w" alt="B">';

        expect(findImageAlts(page, want('a', 'b'))).toEqual(new Map([['a', 'A'], ['b', 'B']]));
    });

    test("keeps a page's empty alt as decorative", () => {
        expect(findImageAlts('<img src="/up/a.png" alt="">', want('a'))).toEqual(new Map([['a', '']]));
    });

    test('drops a picture the page describes two ways', () => {
        expect(findImageAlts('<img src="/x/hero.jpg" alt="One"><img src="/y/hero.jpg" alt="Two">', want('hero')).size).toBe(0);
    });

    test('ignores pictures not wanted, pictures without alt, and alts that are file names', () => {
        expect(findImageAlts('<img src="/a.png" alt="A"><img src="/b.png"><img src="/c.png" alt="IMG_2041.JPG">', want('b', 'c')).size).toBe(0);
    });

    // Two pictures can share a file name ("image.png"): an alt is only trusted when the page never shows the name another way.
    test('a picture the page also shows without alt, decorative, or named by its file gets nothing', () => {
        expect(findImageAlts('<img src="/2026/12/image.png"><aside><img src="/2025/01/image-150x150.png" alt="Related: last year"></aside>', want('image')).size).toBe(0);
        expect(findImageAlts('<img src="/2026/12/hero.jpg"><aside><img src="/2025/01/hero.jpg" alt=""></aside>', want('hero')).size).toBe(0);
        expect(findImageAlts('<img src="/a/hero.jpg" alt="hero.jpg"><img src="/b/hero.jpg" alt="Other picture">', want('hero')).size).toBe(0);
    });

    // Real srcsets list a dozen sizes; a hostile one with thousands would run far past the parse budget.
    test('reads at most 32 sizes of one srcset', () => {
        const page = `<img srcset="${Array.from({ length: 40 }, (_, i) => `/up/p${i}.png ${i + 1}w`).join(', ')}" alt="A">`;

        expect(findImageAlts(page, want('p31')).get('p31')).toBe('A');
        expect(findImageAlts(page, want('p39')).size).toBe(0);
    });

    test('cleans a hostile alt: cut, no control characters, markup kept as plain text', () => {
        const alt = findImageAlts(`<img src="/a.png" alt="&quot;&gt;&lt;script&gt;\u0000${'x'.repeat(5000)}">`, want('a')).get('a')!;

        expect(alt.length).toBeLessThanOrEqual(IMAGE_ALT_MAX);
        expect(alt).not.toContain('\u0000');
        expect(alt.startsWith('"><script>')).toBe(true);
    });
});
