// Building, checking and rewriting image links: the signature, and article HTML that never names an outside image.

import { describe, expect, test } from 'bun:test';
import { DomUtils, parseDocument } from 'htmlparser2';
import sanitize from 'sanitize-html';
import { decodeFeed, normalizeFeed } from '../../../src/lib/feed';
import { hasValidSignature, iconLink, prepareArticleHtml, proxiedLink, READ_RULES } from '../../../src/modules/images/images.links';
import { curatedFixtures, readFixture } from '../../helpers/fixtures';
import { quickestMs } from '../../helpers/timing';

const SRC = 'https://cdn.example/a.jpg';
// What a screen reader hears for an image nobody described.
const UNDESCRIBED = 'Image with no description';

const REASON = "this player can't play inside Frontpage";

function sigOf(link: string | null): string {
    return new URL(link ?? '').searchParams.get('sig') ?? '';
}

function htmlOf(storedHtml: string): string {
    return prepareArticleHtml(storedHtml).html;
}

function elementsIn(html: string, name: string) {
    return DomUtils.getElementsByTagName(name, parseDocument(html));
}

function idsIn(html: string): string[] {
    return DomUtils.getElementsByTagName(() => true, parseDocument(html)).flatMap((element) => element.attribs.id ?? []);
}

function medianMs(run: () => void): number {
    const times = Array.from({ length: 50 }, () => {
        const start = performance.now();

        run();

        return performance.now() - start;
    });

    return times.sort((a, b) => a - b)[25] ?? 0;
}

describe('iconLink', () => {
    test('is null without a hash', () => expect(iconLink('f1', null)).toBeNull());

    test('builds the absolute path', () => expect(iconLink('f1', 'abc')).toBe('http://localhost:4000/api/images/icons/f1/abc'));
});

describe('proxiedLink', () => {
    test('is null when the encoded address is over 2048 characters', () => {
        const source = `https://cdn.example/${'é'.repeat(400)}.jpg`;

        expect(source.length).toBeLessThan(2048);
        expect(proxiedLink('thumbnail', source)).toBeNull();
    });
});

describe('signatures', () => {
    test('a link verifies', () => {
        const link = new URL(proxiedLink('thumbnail', SRC) ?? '');

        expect(link.origin).toBe('http://localhost:4000');
        expect(link.searchParams.get('url')).toBe(SRC);
        expect(hasValidSignature('thumbnail', SRC, sigOf(link.href))).toBe(true);
    });

    test('one changed character fails', () => {
        const sig = sigOf(proxiedLink('full', SRC));
        const changed = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);

        expect(hasValidSignature('full', SRC, changed)).toBe(false);
        expect(hasValidSignature('full', `${SRC}x`, sig)).toBe(false);
    });

    test('a shorter or longer signature fails without throwing', () => {
        const sig = sigOf(proxiedLink('full', SRC));

        expect(hasValidSignature('full', SRC, sig.slice(0, 10))).toBe(false);
        expect(hasValidSignature('full', SRC, `${sig}A`)).toBe(false);
        expect(hasValidSignature('full', SRC, '')).toBe(false);
    });

    test('the kind is part of the signature', () => {
        expect(hasValidSignature('full', SRC, sigOf(proxiedLink('thumbnail', SRC)))).toBe(false);
    });

    test('only http(s) sources get a link', () => {
        expect(proxiedLink('full', null)).toBeNull();
        expect(proxiedLink('full', 'data:image/png;base64,AAAA')).toBeNull();
    });
});

describe('prepareArticleHtml', () => {
    test('a picture whose feed gave no size gets the one we saw; any the feed gave stays', () => {
        const imageSizes = new Map(['a', 'b', 'c'].map((name) => [`https://pics.example/${name}.jpg`, { width: 800, height: 400 }]));
        const { html } = prepareArticleHtml(
            '<img src="https://pics.example/a.jpg"><img src="https://pics.example/b.jpg" width="640" height="480"><img src="https://pics.example/c.jpg" width="120"><img src="https://pics.example/new.jpg">',
            { imageSizes },
        );
        const sizes = [...html.matchAll(/<img[^>]*>/g)].map(([tag]) => [/ width="(\d+)"/.exec(tag)?.[1], / height="(\d+)"/.exec(tag)?.[1]]);

        expect(sizes).toEqual([['800', '400'], ['640', '480'], ['120', undefined], [undefined, undefined]]);
    });

    test('drops a sign-off sent as loose text after the last block (MacRumors)', () => {
        const out = htmlOf(
            'The story, as lines.<br><br>And its second line.<blockquote>A quote.</blockquote>The end of the story.<div>Tag: <a href="/t">Adobe</a></div>This article, "<a href="/a">Title</a>" first appeared on <a href="/">Site.com</a><br><br><a href="/f">Discuss this article</a> in our forums<br><br>',
        );

        expect(out).toContain('The end of the story.');
        expect(out).not.toContain('first appeared');
        expect(out).not.toContain('Tag:');
    });

    // Feeds pad between blocks with &nbsp; text and empty paragraphs, which a reader draws as blank lines.
    test('drops nbsp-only text between blocks and empty paragraphs, keeping an nbsp between inline words', () => {
        const out = htmlOf(
            '<div><p>One</p>\n \n<h2>Two</h2><p> </p><p> <br> </p><ul><li>Three</li></ul></div><p>a <em>b</em> <strong>c</strong></p>',
        );

        expect(out).toBe('<div><p>One</p><h2>Two</h2><ul><li>Three</li></ul></div><p>a <em>b</em> <strong>c</strong></p>');
    });

    // A <br> at the edge of a block draws an empty line on top of the block gap; between inline text it's a line break.
    test('drops empty captions, headings, list items and quotes, an emptied quote too', () => {
        expect(htmlOf('<p>x</p><figure><img src="https://x/a.png" alt="a"><figcaption> </figcaption></figure><h2></h2><ul><li>y</li><li> </li></ul><blockquote><p>&nbsp;</p></blockquote>')).not.toMatch(
            /<figcaption|<h2|<li>\s*<\/li>|<blockquote/,
        );
    });

    test.each([
        ['a list item', '<ul><li><p>Advertisement</p></li><li>The point.</li></ul>', '<ul><li>The point.</li></ul>'],
        ['a list item holding a link line', '<ul><li>The point.</li><li><p>Read: <a href="/r">Another story</a></p></li></ul>', '<ul><li>The point.</li></ul>'],
        ['a quote', '<blockquote><p>Advertisement</p></blockquote>', ''],
    ])('drops %s the cleanup emptied', (_, html, expected) => {
        const story = '<p>The story itself.</p><p>And how it ends.</p>';

        expect(htmlOf(`${story}${html}<p>A closing line of the story.</p>`)).toBe(`${story}${expected}<p>A closing line of the story.</p>`);
    });

    test('drops line breaks beside blocks, keeping those between inline content', () => {
        const out = htmlOf('<p>One</p><br><hr><br><p>Two</p>\n<br>\n<br>\n<strong>Read</strong><br><p>a<br>b<br><br>c<br></p><em>d<br></em>e');

        expect(out).toBe('<p>One</p><hr /><p>Two</p>\n\n\n<p><strong>Read</strong></p><p>a<br />b<br /><br />c</p><p><em>d<br /></em>e</p>');
    });

    // Loose inline content among blocks has no box to space, so it sat flush under the block before it.
    test('wraps loose inline content among blocks in a paragraph, leaving inline-only blocks alone', () => {
        const out = htmlOf('<p>One</p>\n<strong>Read</strong> more\n<div><h2>T</h2>tail <em>x</em></div><blockquote>Only inline</blockquote>');

        expect(out).toBe('<p>One</p>\n<p><strong>Read</strong> more\n</p><div><h2>T</h2><p>tail <em>x</em></p></div><blockquote>Only inline</blockquote>');
    });

    // Feeds start sections at h2, h3 or h4; the page title is the only h1, so the article's top level becomes h2.
    test('shifts headings so the top level is h2, keeping their steps', () => {
        expect(htmlOf('<h3>A</h3><p>x</p><h4>B</h4><blockquote><h3>C</h3></blockquote>')).toBe('<h2>A</h2><p>x</p><h3>B</h3><blockquote><h2>C</h2></blockquote>');
    });

    test('moves a lone h1 down to h2, and never past h6', () => {
        expect(htmlOf('<h1>A</h1><h6>B</h6>')).toBe('<h2>A</h2><h6>B</h6>');
    });

    test('leaves an article with no headings, or already at h2, as it is', () => {
        expect(htmlOf('<p>x</p>')).toBe('<p>x</p>');
        expect(htmlOf('<h2>A</h2><h3>B</h3>')).toBe('<h2>A</h2><h3>B</h3>');
    });

    test('removes a script and an onerror that older ingest rules let through', () => {
        const out = htmlOf('<img src="https://x/a.png" onerror="alert(1)"><script>alert(2)</script>');

        expect(out).not.toContain('onerror');
        expect(out).not.toContain('<script');
        expect(out).not.toContain('alert');
    });

    test('rewrites a YouTube embed to youtube-nocookie', () => {
        const out = htmlOf(
            '<iframe src="https://www.youtube.com/embed/abc"></iframe><iframe src="https://youtube.com/embed/abc"></iframe>' +
            '<iframe src="https://player.vimeo.com/video/1"></iframe>',
        );
        const sources = elementsIn(out, 'iframe').map((frame) => frame.attribs.src);

        expect(sources).toEqual([
            'https://www.youtube-nocookie.com/embed/abc',
            'https://www.youtube-nocookie.com/embed/abc',
            'https://player.vimeo.com/video/1',
        ]);
        expect(out).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"');
    });

    // The site's policy lets in only https frames, and browsers block the others on an https page.
    test('a player embedded with http, or another port, is asked for over https', () => {
        const out = htmlOf('<iframe src="http://www.youtube.com/embed/abc"></iframe><iframe src="http://player.vimeo.com:8080/video/1?h=2#t=3"></iframe>');

        expect(elementsIn(out, 'iframe').map((frame) => frame.attribs.src)).toEqual(['https://www.youtube-nocookie.com/embed/abc', 'https://player.vimeo.com/video/1?h=2#t=3']);
    });

    test('drops userinfo when it moves YouTube to the no-cookie host', () => {
        const out = htmlOf('<iframe src="https://u:p@www.youtube.com/embed/abc"></iframe>');

        expect(elementsIn(out, 'iframe')[0]?.attribs.src).toBe('https://www.youtube-nocookie.com/embed/abc');
    });

    test('puts a player card after its feed link, keeping the link when it has other content', () => {
        const out = htmlOf('<a href="https://x.example/p">Read <video src="https://cdn.example/v.mp4"></video>more</a>');
        const html = parseDocument(out);

        expect(out).toContain('Read more</a></p><figure data-media="video">');
        expect(DomUtils.getElementsByTagName('a', html).filter((link) => DomUtils.getElementsByTagName('a', link).length > 1)).toEqual([]);
        expect(out).not.toMatch(/<a[^>]*><figure/);
    });

    test('removes a feed link left empty by its player, so no stray tab stop remains', () => {
        const out = htmlOf('<a href="https://x.example/p"><video src="https://cdn.example/v.mp4"></video></a>');

        expect(elementsIn(out, 'a').map((link) => link.attribs.href)).toEqual(['https://cdn.example/v.mp4']);
        expect(out).toMatch(/^<figure data-media="video">/);
    });

    test('puts a video card after its paragraph instead of inside it', () => {
        const out = htmlOf('<p>Before <video src="https://cdn.example/v.mp4"></video> after</p>');

        expect(out).toMatch(/^<p>Before {2}after<\/p><figure data-media="video">/);
        expect(htmlOf('<p><audio src="https://cdn.example/a.mp3"></audio></p>')).toMatch(/^<a href="[^"]+" data-media="audio"/);
    });

    test('the read pass removes an outside image or still, and a youtube.com iframe, that stage 1 never rewrote', () => {
        const proxied = proxiedLink('full', SRC) ?? '';
        const out = sanitize(
            `<img src="${SRC}"><img src="${proxied}"><picture><source srcset="${SRC}"><source srcset="${proxied}"></picture>` +
            '<iframe src="https://www.youtube.com/embed/abc"></iframe>',
            READ_RULES,
        );

        expect(elementsIn(out, 'img').map((img) => img.attribs.src)).toEqual([proxied]);
        expect(elementsIn(out, 'source').map((source) => source.attribs.srcset)).toEqual([proxied]);
        expect(out).not.toContain('youtube.com');
    });

    test('turns an iframe from another host into an embed card', () => {
        const out = htmlOf('<iframe src="https://open.spotify.com/embed/track/1"></iframe>');

        expect(out).not.toContain('<iframe');
        expect(out).toContain('<a href="https://open.spotify.com/embed/track/1" data-media="embed"');
        expect(out).toContain(`<strong>Open on open.spotify.com</strong> <span>Player · ${REASON}</span></a>`);
    });

    test('an embedded tweet keeps its text, loses its attribution line and gets a card to the post', () => {
        const out = htmlOf(
            '<blockquote class="twitter-tweet"><p>Shipping the new parser today.</p>— Jane Doe (@jane) <a href="https://twitter.com/jane/status/1234567890?ref_src=twsrc">December 3, 2026</a></blockquote>',
        );

        expect(out).toContain('<blockquote><p>Shipping the new parser today.</p></blockquote>');
        expect(out).not.toContain('@jane');
        expect(out).toContain('<a href="https://twitter.com/jane/status/1234567890?ref_src=twsrc" data-media="embed"');
    });

    test('an embedded Reddit post, only links, becomes the card alone', () => {
        const out = htmlOf('<blockquote class="reddit-embed-bq"><a href="https://www.reddit.com/r/css/comments/abc/subgrid/">Subgrid is here</a><br> by <a href="https://www.reddit.com/user/x/">u/x</a> in <a href="https://www.reddit.com/r/css/">r/css</a></blockquote>');

        expect(out).not.toContain('<blockquote');
        expect(out).toContain('<a href="https://www.reddit.com/r/css/comments/abc/subgrid/" data-media="embed"');
    });

    test('a tweet written without paragraphs keeps its text and still gets the card', () => {
        const out = htmlOf('<blockquote>Shipping the new parser today, after a long week. <a href="https://x.com/jane/status/42">December 3, 2026</a></blockquote>');

        expect(out).toContain('Shipping the new parser today, after a long week.');
        expect(out).toContain('<a href="https://x.com/jane/status/42" data-media="embed"');
    });

    test('the post card names a post, not a player', () => {
        const out = htmlOf('<blockquote><p>Shipping today.</p>— Jane Doe (@jane) <a href="https://x.com/jane/status/42">December 3, 2026</a></blockquote>');

        expect(out).toContain('<strong>Open post on x.com</strong>');
        expect(out).not.toContain('player');
    });

    test('a quote that only cites a tweet inside its text gets no card', () => {
        const html = '<blockquote><p>As Musk <a href="https://x.com/elon/status/1">tweeted</a>, the plan is off.</p></blockquote>';

        expect(htmlOf(html)).not.toContain('data-media');
    });

    test('a short tweet without paragraphs keeps its words', () => {
        expect(htmlOf('<blockquote>Ship it today. — @ceo <a href="https://x.com/ceo/status/7">May 1</a></blockquote>')).toContain('Ship it today.');
    });

    test('a quote with an ordinary link stays a quote', () => {
        const html = '<blockquote><p>Read <a href="https://e.x/a">the essay</a>.</p></blockquote>';

        expect(htmlOf(html)).toContain('<blockquote><p>Read <a href="https://e.x/a"');
        expect(htmlOf(html)).not.toContain('data-media');
    });

    test('turns audio into a Postmark card', () => {
        const out = htmlOf('<audio src="https://www.spotify.com/ep/1.mp3" controls></audio>');
        const [card] = elementsIn(out, 'a');

        expect(out).not.toContain('<audio');
        expect(card?.attribs).toEqual({
            href: 'https://www.spotify.com/ep/1.mp3',
            'data-media': 'audio',
            rel: 'noopener noreferrer nofollow',
            target: '_blank',
        });
        expect(out).toContain(`<strong>Listen on spotify.com</strong> <span>Audio · ${REASON}</span></a>`);
    });

    test('turns a video with a poster into a figure with the proxied poster', () => {
        const out = htmlOf(`<video src="https://www.dailymotion.com/v.mp4" poster="${SRC}" controls></video>`);
        const [figure] = elementsIn(out, 'figure');
        const [poster] = elementsIn(out, 'img');
        const posterLink = new URL(poster?.attribs.src ?? '');

        expect(out).not.toContain('<video');
        expect(figure?.attribs['data-media']).toBe('video');
        expect(posterLink.pathname).toBe('/api/images/full');
        expect(hasValidSignature('full', SRC, posterLink.searchParams.get('sig') ?? '')).toBe(true);
        expect(poster?.attribs.alt).toBe('');
        expect(out).toContain('<a href="https://www.dailymotion.com/v.mp4"');
        expect(out).toContain(`<strong>Watch on dailymotion.com</strong> <span>Video · ${REASON}</span></a></figure>`);
    });

    test('turns a video without a poster into a card figure without an img', () => {
        const out = htmlOf('<video src="https://cdn.example/v.mp4" controls></video>');

        expect(out).toMatch(/^<figure data-media="video"><a href="https:\/\/cdn\.example\/v\.mp4"[^>]*><strong>/);
        expect(out.match(/data-media/g)).toHaveLength(1);
        expect(out).not.toContain('<img');
    });

    test('a video whose address is in a child source still becomes a card', () => {
        const out = htmlOf('<video controls><source src="https://cdn.example/v.webm" type="video/webm"><source src="https://cdn.example/v.mp4"></video>');

        expect(out).toContain('<a href="https://cdn.example/v.webm"');
        expect(out).toContain('Watch on cdn.example');
        expect(out).not.toContain('<source');
    });

    test('drops a video or audio without a usable address', () => {
        expect(htmlOf('<p>a</p><video controls></video><audio src="javascript:alert(1)"></audio>')).toBe('<p>a</p>');
    });

    // Many feeds leave alt out: without one a screen reader reads the image's (signed proxy) link aloud, and alt="" would
    // hide a picture that may carry the article's content.
    test("an image without alt is named as undescribed; a feed's own alt, empty or not, is kept", () => {
        const [bare, described, empty] = elementsIn(htmlOf(`<p><img src="${SRC}"><img src="${SRC}" alt="A cat"><img src="${SRC}" alt=""></p>`), 'img');

        expect(bare?.attribs.alt).toBe(UNDESCRIBED);
        expect(described?.attribs.alt).toBe('A cat');
        expect(empty?.attribs.alt).toBe('');
    });

    describe('alt text read from the article page', () => {
        const CHART = '<p><img src="https://cdn.example/up/chart-1024x683.png"></p>';
        const altOf = (html: string, imageAlts: Record<string, string>) => elementsIn(prepareArticleHtml(html, { imageAlts }).html, 'img')[0]?.attribs.alt;

        test('an image gets the alt its page gave, matched across sizes', () => expect(altOf(CHART, { chart: 'Sales by year' })).toBe('Sales by year'));

        test("the page's empty alt marks the image decorative", () => expect(altOf(CHART, { chart: '' })).toBe(''));

        test("the feed's own alt wins over the page's", () => {
            expect(altOf('<p><img src="https://cdn.example/chart.png" alt="Feed alt"></p>', { chart: 'Page alt' })).toBe('Feed alt');
        });

        test('a key named like an object property is never read from the prototype', () => {
            expect(altOf('<p><img src="https://cdn.example/constructor.png"></p>', {})).toBe(UNDESCRIBED);
        });

        test('a page alt with markup stays inside the attribute', () => {
            const hostile = '"><script>alert(1)</script>';
            const { html } = prepareArticleHtml(CHART, { imageAlts: { chart: hostile } });

            expect(html).not.toContain('<script');
            expect(elementsIn(html, 'img')[0]?.attribs.alt).toBe(hostile);
        });
    });

    // Their caption or their link already says what they are.
    test('a captioned image, and a second image in a link, stay decorative', () => {
        const [captioned] = elementsIn(htmlOf(`<figure><img src="${SRC}"><figcaption>A chart</figcaption></figure>`), 'img');
        const [first, second] = elementsIn(htmlOf(`<p><a href="https://site.test/x"><img src="${SRC}"><img src="https://cdn.example/b.jpg"></a></p>`), 'img');

        expect(captioned?.attribs.alt).toBe('');
        expect(first?.attribs.alt).toBe('Image on site.test');
        expect(second?.attribs.alt).toBe('');
    });

    // A hostile feed's thousands of bare images in one figure must not stall the server: each used to walk the whole figure.
    test('naming thousands of undescribed images in one figure stays fast', () => {
        const html = `<figure>${`<img src="${SRC}">`.repeat(5000)}<figcaption>A gallery</figcaption></figure>`;
        const start = performance.now();

        htmlOf(html);

        expect(performance.now() - start).toBeLessThan(1000);
    });

    // A link whose only content is an image with no alt would have no name at all.
    test('an image that is a link\'s only content names the link: its title, else its site', () => {
        const [titled, bare] = elementsIn(
            htmlOf(`<p><a href="https://site.test/big.png"><img src="${SRC}" title="Full size chart"></a> <a href="https://site.test/x.png"><img src="${SRC}"></a></p>`),
            'img',
        );

        expect(titled?.attribs.alt).toBe('Full size chart');
        expect(bare?.attribs.alt).toBe('Image on site.test');
    });

    test('a link of several images without alt is named by its first', () => {
        const [first, second] = elementsIn(htmlOf(`<p><a href="https://site.test/gallery"><img src="${SRC}"><img src="${SRC}"></a></p>`), 'img');

        expect(first?.attribs.alt).toBe('Image on site.test');
        expect(second?.attribs.alt).toBe('');
    });

    // A link with nothing to say (empty, or an icon the sanitizer removed) would be a nameless, invisible tab stop.
    test('a link with no text and no image is dropped, its anchors without href kept', () => {
        const out = htmlOf('<p>Read <a href="https://site.test/x"></a>this <a href="https://site.test/y"> </a>now<a name="fn1"></a></p>');

        expect(elementsIn(out, 'a').map((link) => link.attribs.href ?? null)).toEqual([null]);
    });

    // Older footnotes mark their target with <a name>: it becomes a prefixed id, as id targets are.
    test('an <a name> target becomes a prefixed id, matching its link', () => {
        const out = htmlOf('<p>A<a href="#note1">1</a></p><p><a name="note1"></a>Note</p>');
        const [link, target] = elementsIn(out, 'a');

        expect(link?.attribs.href).toBe('#feed-note1');
        expect(target?.attribs.id).toBe('feed-note1');
        expect(target?.attribs.name).toBeUndefined();
        expect(target?.attribs.target).toBeUndefined();
    });

    test('an image beside a link\'s text stays decorative', () => {
        const [img] = elementsIn(htmlOf(`<p><a href="https://site.test/x"><img src="${SRC}"> Read more</a></p>`), 'img');

        expect(img?.attribs.alt).toBe('');
    });

    // Footnotes stay in the article: the feed's ids get a prefix so they can't collide with the app's, and their links
    // follow; in-page links open in this tab.
    test('in-page links and their targets get a feed- prefix and no new tab', () => {
        const out = htmlOf('<p>A<sup><a href="#fn1">1</a></sup></p><ol><li id="fn1">Note</li></ol>');
        const [link] = elementsIn(out, 'a');

        expect(link?.attribs.href).toBe('#feed-fn1');
        expect(link?.attribs.target).toBeUndefined();
        expect(elementsIn(out, 'li')[0]?.attribs.id).toBe('feed-fn1');
    });

    // A repeated id would send a footnote link or a table's caption label to the wrong element: repeats get a number
    // no id in the article uses, and <a name> targets share the same pool.
    test.each([
        ['two copies', '<p id="main">a</p><p id="main">b</p>', ['feed-main', 'feed-main-2']],
        ['three copies', '<p id="main">a</p><p id="main">b</p><p id="main">c</p>', ['feed-main', 'feed-main-2', 'feed-main-3']],
        ['a real main-2 later on', '<p id="main">a</p><p id="main">b</p><p id="main-2">c</p>', ['feed-main', 'feed-main-3', 'feed-main-2']],
        ['an <a name> and an id', '<p><a name="fn1">1</a></p><p id="fn1">x</p>', ['feed-fn1', 'feed-fn1-2']],
        ['a real <a name="main-2"> later on', '<p id="main">a</p><p id="main">b</p><p><a name="main-2">c</a></p>', ['feed-main', 'feed-main-3', 'feed-main-2']],
    ])('repeated ids become unique: %s', (_, html, ids) => {
        expect(idsIn(htmlOf(html))).toEqual(ids);
    });

    // Runs on every read: a hostile feed's thousands of copies of one id must not stall the server.
    test('numbering thousands of copies of one id stays fast', () => {
        const html = '<p id="a">x</p>'.repeat(10_000);
        const start = performance.now();

        htmlOf(html);

        expect(performance.now() - start).toBeLessThan(1000);
    });

    test('a link to a repeated id goes to the first copy', () => {
        const out = htmlOf('<p><a href="#main">go</a></p><p id="main">a</p><p id="main">b</p>');

        expect(elementsIn(out, 'a')[0]?.attribs.href).toBe('#feed-main');
    });

    test('every curated fixture article ends up with unique ids', () => {
        const repeated = curatedFixtures
            .flatMap((fixture) => normalizeFeed(decodeFeed(readFixture(`curated/${fixture.file}`)), { url: fixture.feedUrl }).items)
            .flatMap((item) => idsIn(htmlOf(item.contentHtml ?? '')).filter((id, index, ids) => ids.indexOf(id) !== index));

        expect(repeated).toEqual([]);
    });

    // A preview can keep a footnote's reference and cut its note: a link to nowhere becomes its text.
    test('an in-page link whose target is not in the article becomes plain text', () => {
        const out = htmlOf('<p>Claim<sup><a href="#fn1">1</a></sup> and <a href="#fn2">2</a></p><ol><li id="fn2">Note</li></ol>');

        expect(elementsIn(out, 'a').map((link) => link.attribs.href)).toEqual(['#feed-fn2']);
        expect(out).toContain('<sup>1</sup>');
    });

    // Hugo and many static sites percent-encode accented ids in their links: the link still finds its note.
    test('an in-page link to an accented id keeps its link, decoded and prefixed', () => {
        const out = htmlOf('<p><a href="#fn%C3%A9">1</a></p><ol><li id="fné">Note</li></ol>');

        expect(elementsIn(out, 'a')[0]?.attribs.href).toBe('#feed-fné');
        expect(elementsIn(out, 'li')[0]?.attribs.id).toBe('feed-fné');
    });

    // A footnote's way back stored before aria-label was kept is a bare arrow: it gets a name.
    test('an in-page link that is only an arrow is named as the way back; a feed\'s own name is kept', () => {
        const [bare, named] = elementsIn(
            htmlOf('<p id="r1">Text<sup id="r2">2</sup></p><ol><li id="n1">Note <a href="#r1">↩︎</a></li><li id="n2">Note <a href="#r2" aria-label="Back to reference 2">↩</a></li></ol>'),
            'a',
        );

        expect(bare?.attribs['aria-label']).toBe('Back to the text');
        expect(named?.attribs['aria-label']).toBe('Back to reference 2');
    });

    // An untitled frame is announced as nothing but "frame".
    test('an embed without a title is named after its site; a feed\'s own title is kept', () => {
        const [untitled, titled] = elementsIn(htmlOf('<iframe src="https://www.youtube.com/embed/abc"></iframe><iframe src="https://player.vimeo.com/video/1" title="Talk"></iframe>'), 'iframe');

        expect(untitled?.attribs.title).toBe('Embedded content from youtube.com');
        expect(titled?.attribs.title).toBe('Talk');
    });

    test('wraps each image in a picture with a reduced-motion still source', () => {
        const out = htmlOf(`<figure><img src="${SRC}" alt="A cat" width="10"></figure>`);
        const [source] = elementsIn(out, 'source');
        const [img] = elementsIn(out, 'img');
        const still = new URL(source?.attribs.srcset ?? '');

        expect(out).toMatch(/^<figure><picture><source [^>]*\/><img [^>]*\/><\/picture><\/figure>$/);
        expect(source?.attribs.media).toBe('(prefers-reduced-motion: reduce)');
        expect(still.pathname).toBe('/api/images/still');
        expect(hasValidSignature('still', SRC, still.searchParams.get('sig') ?? '')).toBe(true);
        expect(new URL(img?.attribs.src ?? '').pathname).toBe('/api/images/full');
        expect(img?.attribs).toMatchObject({ alt: 'A cat', width: '10', loading: 'lazy' });
    });

    test('a feed cannot forge a card', () => {
        const out = htmlOf('<a href="https://x.example/" data-media="audio">a</a><figure data-media="evil">b</figure>');

        expect(out).not.toContain('data-media');
    });

    test('never sends srcset or sizes from the feed', () => {
        const out = htmlOf(
            `<img src="${SRC}" srcset="${SRC} 2x" sizes="100vw"><img srcset="${SRC} 2x"><img src="data:x">` +
            `<picture><source srcset="${SRC} 1x" type="image/webp"><img src="${SRC}"></picture>`,
        );

        expect(out).not.toContain('sizes');
        expect(out).not.toContain('https://cdn.example');
        expect(out).not.toContain('image/webp');
        expect(elementsIn(out, 'img')).toHaveLength(2);
        expect(elementsIn(out, 'picture')).toHaveLength(2);
    });

    test('keeps the rest of the HTML unchanged', () => {
        const html = '<p>Read <a href="https://blog.example/post" rel="noopener noreferrer nofollow" target="_blank">this</a></p>';

        expect(htmlOf(html)).toBe(html);
    });

    test('an embedded post with thousands of spaces stays fast', () => {
        const html = `<blockquote class="twitter-tweet">${' \n'.repeat(25_000)}x<a href="https://twitter.com/ada/status/1">link</a></blockquote>`;
        const started = performance.now();

        htmlOf(html);
        expect(performance.now() - started).toBeLessThan(1_000);
    });

    test.each([
        ['line breaks', '<br>'],
        ['loose words between blocks', '<p>a</p>a<b>b</b>'],
        ['blank lines between paragraphs', '&nbsp;<p>a</p>'],
    ])('the largest article of only %s opens within a second', (_what, unit) => {
        const started = performance.now();

        htmlOf(unit.repeat(1_000_000 / unit.length));
        expect(performance.now() - started).toBeLessThan(1_500);
    });

    // Just under the number of elements that still get their blank lines tidied.
    test.each([
        ['at the start of an article', ''],
        ['between words', 'x'],
    ])('thousands of line breaks and spaces %s are tidied quickly', (_where, before) => {
        const html = `${before}${'<br> '.repeat(24_500)}x`;

        expect(quickestMs(() => htmlOf(html))).toBeLessThan(400);
    });

    test('shows the first 500 pictures of an article, and keeps its words', () => {
        const out = htmlOf(`${'<img src="https://x.example/a.png">'.repeat(600)}<p>The end.</p>`);

        expect(elementsIn(out, 'img')).toHaveLength(500);
        expect(out).toContain('<p>The end.</p>');
        expect(quickestMs(() => htmlOf('<img src=b>'.repeat(80_000)))).toBeLessThan(1_500);
    });

    test('a stored article nested too deep opens without its text instead of failing', () => {
        const started = performance.now();

        expect(prepareArticleHtml('<div>'.repeat(60_000) + 'x')).toEqual({ html: '', readingMinutes: 1 });
        // Bold that is never closed goes, and the words stay.
        expect(prepareArticleHtml('<b>'.repeat(60_000) + 'x').html).toContain('x');
        expect(performance.now() - started).toBeLessThan(200);
    });

    test('counts reading time from words, minimum 1', () => {
        expect(prepareArticleHtml(`<p>${'word '.repeat(230)}</p><p>${'other '.repeat(230)}</p>`).readingMinutes).toBe(2);
        expect(prepareArticleHtml(`<p>${'word '.repeat(231)}</p>`).readingMinutes).toBe(2);
        expect(prepareArticleHtml('').readingMinutes).toBe(1);
    });

    test.skipIf(!process.env.BENCH)('prepareArticleHtml speed', () => {
        const articles = curatedFixtures
            .flatMap((fixture) => normalizeFeed(decodeFeed(readFixture(`curated/${fixture.file}`)), { url: fixture.feedUrl }).items)
            .map((item) => item.contentHtml)
            .filter(Boolean)
            .sort((a, b) => a.length - b.length);
        let large = '';

        while (large.length < 500_000)
            large += articles.join('');

        large = large.slice(0, 500_000);

        const p90 = articles[Math.floor(articles.length * 0.9)] ?? '';

        console.log(`500 KB: ${medianMs(() => prepareArticleHtml(large)).toFixed(2)} ms`);
        console.log(`p90 article (${p90.length} B): ${medianMs(() => prepareArticleHtml(p90)).toFixed(2)} ms`);
        console.log(`all ${articles.length} samples: ${medianMs(() => articles.forEach((html) => prepareArticleHtml(html))).toFixed(2)} ms`);
    });
});
