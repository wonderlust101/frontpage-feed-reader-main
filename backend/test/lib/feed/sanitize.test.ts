import { describe, expect, test } from 'bun:test';
import { sanitizeFeedHtml } from '../../../src/lib/feed/sanitize';
import { htmlToText } from '../../../src/lib/feed/text';

const BASE = 'https://blog.example/posts/hello';

describe('sanitizeFeedHtml', () => {
    describe('clutter by class', () => {
        test('drops a sharing block', () => {
            expect(sanitizeFeedHtml('<div class="sharedaddy sd-block">Share this</div><p>Body</p>')).toBe('<p>Body</p>');
        });

        test('KaTeX keeps its shown formula once, without the LaTeX source', () => {
            const out = sanitizeFeedHtml(
                '<p>So <span class="katex"><span class="katex-mathml"><math><semantics><mi>C</mi><annotation encoding="application/x-tex">C \\approx 6ND</annotation></semantics></math></span><span class="katex-html">C≈6ND</span></span>.</p>',
            );

            expect(htmlToText(out).match(/C≈6ND/g)).toHaveLength(1);
            expect(out).not.toContain('approx');
        });

        test('keeps a block with a clutter class when it holds over 2,000 characters (a theme wrapping the article)', () => {
            const article = 'Real article text. '.repeat(120);

            expect(htmlToText(sanitizeFeedHtml(`<div class="related-posts"><p>${article}</p></div>`))).toBe(article.trim());
        });

        test('matches whole class names only', () => {
            expect(sanitizeFeedHtml('<div class="sharedaddy-like">Kept</div>')).toContain('Kept');
        });
    });

    test.each([
        ['<script> blocks', '<p>ok</p><script>alert(1)</script>', /<script|alert/],
        ['<style> blocks', '<style>body{display:none}</style><p>ok</p>', /<style|display/],
        ['event handlers', '<p onclick="alert(1)">ok</p><img src="/a.png" onerror="alert(1)">', /onclick|onerror/],
        ['javascript: links', '<a href="javascript:alert(1)">x</a>', /javascript:/i],
        ['entity-obfuscated javascript: links', '<a href="JaVaScRiPt&#58;alert(1)">x</a>', /javascript/i],
        ['data: links', '<a href="data:text/html,<script>alert(1)</script>">x</a>', /data:/],
        ['svg payloads', '<svg onload="alert(1)"><circle r="1"/></svg>', /<svg|onload/],
        ['forms', '<form action="https://evil.example"><input name="password"></form>', /<form|<input/],
        ['object/embed', '<object data="x.swf"></object><embed src="x.swf">', /<object|<embed/],
        ['inline styles', '<p style="position:fixed">ok</p>', /style=/],
        ['unknown schemes', '<a href="ms-msdt:/id PCWDiagnostic">x</a>', /ms-msdt/],
        ['file: links', '<a href="file:///etc/passwd">x</a>', /file:/],
        ['javascript: split by a newline', '<a href="java&#10;script:alert(1)">x</a>', /script:/],
        ['javascript: in a video poster', '<video src="v.mp4" poster="javascript:alert(1)"></video>', /poster|javascript/],
        ['unsafe srcset candidates', '<img src="a.png" srcset="javascript:alert(1) 1x, b.png 2x">', /javascript/],
    ])('removes %s', (_label, html, forbidden) => {
        expect(sanitizeFeedHtml(html, BASE)).not.toMatch(forbidden);
    });

    test('keeps semantic structure', () => {
        const html =
            '<h2>Title</h2><p>Some <em>em</em> and <strong>strong</strong>.</p><ul><li>one</li></ul>' +
            '<blockquote>quote</blockquote><pre><code class="language-ts">let a = 1;</code></pre>' +
            '<figure><img src="https://cdn.example/a.png" alt="A"><figcaption>Cap</figcaption></figure>' +
            '<table><tr><td>cell</td></tr></table>';
        const out = sanitizeFeedHtml(html, BASE);

        for (const tag of ['<h2>', '<em>', '<strong>', '<ul>', '<li>', '<blockquote>', '<figcaption>', '<td>'])
            expect(out).toContain(tag);

        expect(out).toContain('<code class="language-ts">');
        expect(out).toContain('alt="A"');
    });

    test('keeps YouTube embeds, sandboxed so they cannot navigate our page', () => {
        const out = sanitizeFeedHtml('<iframe src="https://www.youtube.com/embed/abc"></iframe>', BASE);

        expect(out).toContain('src="https://www.youtube.com/embed/abc"');
        expect(out).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"');
        expect(out).not.toContain('allow-top-navigation');
    });

    test('a feed cannot loosen the iframe sandbox', () => {
        const out = sanitizeFeedHtml('<iframe src="https://www.youtube.com/embed/abc" sandbox="allow-top-navigation allow-forms"></iframe>', BASE);

        expect(out).not.toContain('allow-top-navigation');
        expect(out).not.toContain('allow-forms');
    });

    test('an iframe from any http(s) host is kept, sandboxed', () => {
        const out = sanitizeFeedHtml('<iframe src="/embed/track/1"></iframe>', 'https://open.spotify.com/');

        expect(out).toContain('src="https://open.spotify.com/embed/track/1"');
        expect(out).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"');
    });

    test('an iframe with a javascript: src is dropped', () => {
        expect(sanitizeFeedHtml('<p>a</p><iframe src="javascript:alert(1)"></iframe>', BASE)).toBe('<p>a</p>');
    });

    test("a feed's data-media is not stored", () => {
        expect(sanitizeFeedHtml('<a href="https://x.example/" data-media="audio">a</a><figure data-media="video">b</figure>', BASE)).not.toContain(
            'data-media',
        );
    });

    test('drops 1×1 tracking pixels (Medium) but keeps real images', () => {
        const html =
            '<p>Text</p><img src="https://medium.com/_/stat?event=post.clientViewed" width="1" height="1" alt=""><img src="https://cdn.example/a.png" width="600" height="1">';
        const out = sanitizeFeedHtml(html, BASE);

        expect(out).not.toContain('_/stat');
        expect(out).toContain('https://cdn.example/a.png');
    });

    test('a tracking pixel sized in px is dropped too', () => {
        expect(sanitizeFeedHtml('<img src="https://t.example/p.gif" width="1px" height="1px">', BASE)).toBe('');
    });

    test('an image without a declared size is kept', () => {
        expect(sanitizeFeedHtml('<img src="https://cdn.example/a.png">', BASE)).toContain('https://cdn.example/a.png');
    });

    test('drops data: images', () => {
        expect(sanitizeFeedHtml('<img src="data:image/svg+xml;base64,PHN2Zz4=">', BASE)).toBe('');
    });

    test('resolves relative links, images and srcsets against the base URL', () => {
        const out = sanitizeFeedHtml('<a href="../about">a</a><img src="img/a.png" srcset="img/a.png 1x, /img/a@2x.png 2x">', BASE);

        expect(out).toContain('href="https://blog.example/about"');
        expect(out).toContain('src="https://blog.example/posts/img/a.png"');
        expect(out).toContain('srcset="https://blog.example/posts/img/a.png 1x, https://blog.example/img/a@2x.png 2x"');
    });

    test('keeps commas inside srcset URLs (Cloudinary / Substack style)', () => {
        const cdn = 'https://res.cloudinary.com/demo/image/upload';
        const out = sanitizeFeedHtml(`<img src="a.png" srcset="${cdn}/w_400,c_fill/cat.jpg 400w, ${cdn}/w_800,c_fill/cat.jpg 800w">`, BASE);

        expect(out).toContain(`srcset="${cdn}/w_400,c_fill/cat.jpg 400w, ${cdn}/w_800,c_fill/cat.jpg 800w"`);
    });

    test('drops empty links instead of turning them into a link to the page itself', () => {
        expect(sanitizeFeedHtml('<a href="">x</a><a href="   ">y</a>', BASE)).not.toContain('href');
    });

    test('drops links that are not valid URLs', () => {
        expect(sanitizeFeedHtml('<a href="http://[bad">x</a>', BASE)).not.toContain('href');
    });

    test('drops relative links when there is no base URL to resolve them against', () => {
        expect(sanitizeFeedHtml('<a href="/about">x</a>')).not.toContain('href');
    });

    test('adds safe rel/target to links', () => {
        expect(sanitizeFeedHtml('<a href="https://x.example">x</a>')).toBe(
            '<a href="https://x.example/" rel="noopener noreferrer nofollow" target="_blank">x</a>',
        );
    });

    // Footnotes: "#fn1" points inside the article, so it stays a fragment in this tab, and the ids it targets are kept.
    test('keeps in-page links as fragments, without a new tab, and keeps ids', () => {
        const out = sanitizeFeedHtml('<p>A<sup><a href="#fn1">1</a></sup></p><ol><li id="fn1">Note <a href="#r1">↩</a></li></ol>', 'https://site.test/post/1');

        expect(out).toContain('<a href="#fn1">1</a>');
        expect(out).toContain('<li id="fn1">');
        expect(out).toContain('<a href="#r1">↩</a>');
    });

    // Some feeds write a footnote as the article's own address plus the fragment: it still points inside the article.
    test("keeps a link to the item's own address plus a fragment in the page", () => {
        expect(sanitizeFeedHtml('<a href="https://site.test/post/1#fn1">1</a>', 'https://site.test/post/1')).toBe('<a href="#fn1">1</a>');
        expect(sanitizeFeedHtml('<a href="https://site.test/other#fn1">1</a>', 'https://site.test/post/1')).toContain('target="_blank"');
    });

    // <a name="fn1"> is a footnote target, not a link: no new-tab attributes.
    test('an anchor without an href gets no forced link attributes', () => {
        expect(sanitizeFeedHtml('<a name="fn1">1</a>', 'https://site.test/post/1')).toBe('<a name="fn1">1</a>');
    });

    // kramdown, Hugo and Pandoc name a footnote's way back ("Back to text"); without it a screen reader hears "↩".
    test("keeps a link's aria-label", () => {
        expect(sanitizeFeedHtml('<a href="#fnref:1" aria-label="Back to text">↩</a>', 'https://site.test/post/1')).toBe(
            '<a href="#fnref:1" aria-label="Back to text">↩</a>',
        );
    });

    describe('form controls', () => {
        test('drops a button with its label', () => {
            expect(sanitizeFeedHtml('<p>Recipe.</p><button>Print</button>')).toBe('<p>Recipe.</p>');
        });

        test('keeps the question on a button that opens an answer', () => {
            const html = sanitizeFeedHtml('<button aria-expanded="false" aria-controls="a1">Can it be frozen?</button><div id="a1"><p>Yes.</p></div>');

            expect(html).toContain('Can it be frozen?');
            expect(html).not.toContain('<button');
        });

        test('drops a small sign-up form with everything in it', () => {
            const html = sanitizeFeedHtml('<p>Story.</p><form><label>Email</label><input name="e"><button>Sign up</button><p>Get the newsletter</p></form>');

            expect(html).toBe('<p>Story.</p>');
        });

        test('keeps an article that sits inside a large form, without the form tag', () => {
            const html = sanitizeFeedHtml(`<form><p>${'Real article text. '.repeat(40)}</p><input name="x"></form>`);

            expect(html).toContain('Real article text.');
            expect(html).not.toContain('<form');
        });

        test('an article in a large form inside a share-class wrapper keeps its text', () => {
            // Over CLUTTER_MAX_TEXT, so the wrapper is weighed as a theme around the article, not as a share bar.
            const html = sanitizeFeedHtml(`<div class="share-buttons"><form><p>${'Real article text. '.repeat(150)}</p></form></div>`);

            expect(html).toContain('Real article text.');
        });

        test("a small form counts its toggle button's text, so a long question inside it stays", () => {
            const html = sanitizeFeedHtml(`<form><button aria-expanded="false">${'Why does the sauce split? '.repeat(20)}</button></form>`);

            expect(html).toContain('Why does the sauce split?');
        });

        test('keeps the question on an accordion button that has no aria attributes', () => {
            expect(sanitizeFeedHtml('<button class="accordion">Can it be frozen?</button><div class="panel"><p>Yes, for three months.</p></div>')).toContain(
                'Can it be frozen?',
            );
        });

        test('keeps a task-list item whose text is a label', () => {
            expect(sanitizeFeedHtml('<ul><li><input type="checkbox"><label>Ship the release</label></li></ul>')).toContain('Ship the release');
        });

        test('keeps a details block and its summary', () => {
            expect(sanitizeFeedHtml('<details><summary>Transcript</summary><p>Words.</p></details>')).toContain('Transcript');
        });
    });

    test('short links can only make an article so much longer: past that, a link keeps its words and a picture goes', () => {
        const base = `https://site.example/${'a'.repeat(1_900)}/`;
        const html = `${'<a href=b>c</a>'.repeat(2_000)}<img src=b><a href="https://other.example/x">c</a>`;
        const out = sanitizeFeedHtml(html, base);

        expect(out.length).toBeLessThan(400_000);
        expect(htmlToText(out)).toBe('c'.repeat(2_001));
        expect(out).toContain(`href="${base}b"`);
        expect(out).not.toContain('<img');
        // One that is absolute already makes nothing longer.
        expect(out).toContain('href="https://other.example/x"');
    });

    test('an ordinary page of relative links keeps every one', () => {
        const out = sanitizeFeedHtml('<li><a href="/recipes/lemon-cake">Lemon cake</a></li>'.repeat(1_000), BASE);

        expect(out.match(/href="https:\/\/blog\.example\/recipes\/lemon-cake"/g)).toHaveLength(1_000);
    });

    test('returns an empty string for empty input', () => {
        expect(sanitizeFeedHtml(null)).toBe('');
        expect(sanitizeFeedHtml('')).toBe('');
    });
});
