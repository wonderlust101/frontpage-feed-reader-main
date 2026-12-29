import { describe, expect, test } from 'bun:test';
import { excerpt, htmlToSummaryText, htmlToText, isOnlyLinkText, openingNote, sanitizeFeedHtml, truncate } from '../../../src/lib/feed/sanitize';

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

    test('returns an empty string for empty input', () => {
        expect(sanitizeFeedHtml(null)).toBe('');
        expect(sanitizeFeedHtml('')).toBe('');
    });
});

describe('htmlToText', () => {
    test('thousands of unclosed line breaks stay fast', () => {
        const started = performance.now();

        htmlToText('<br '.repeat(100_000));
        expect(performance.now() - started).toBeLessThan(500);
    });

    test('strips tags and scripts, keeping words apart across blocks', () => {
        expect(htmlToText('<p>Hello</p><p>world<script>alert(1)</script></p>')).toBe('Hello. world');
        expect(htmlToText('one<br>two <table><tr><td>a</td><td>b</td></tr></table>')).toBe('one two a b');
    });

    test('a paragraph that ends without punctuation reads as its own sentence (the Guardian)', () => {
        expect(htmlToText('<p>Holt was suspended for two years</p> <p>He denies it.</p>')).toBe('Holt was suspended for two years. He denies it.');
        expect(htmlToText('<p>Already ends.</p><p>“Quoted”</p><p>Next</p>')).toBe('Already ends. “Quoted” Next');
    });

    test('a lone paragraph gets no full stop, so titles stay as they are', () => {
        expect(htmlToText('<p>A title</p>')).toBe('A title');
    });

    test('drops zero-width characters', () => {
        expect(htmlToText('in\u2060side\u200Bwords')).toBe('insidewords');
    });

    test('decodes entities, including double-encoded ones', () => {
        expect(htmlToText('Tom &amp;amp; Jerry &#8217;s &lt;b&gt;')).toBe('Tom & Jerry ’s <b>');
    });

    test('truncates at a word boundary', () => {
        const text = htmlToText('<p>one two three four five six seven</p>', 20);

        expect(text.length).toBeLessThanOrEqual(20);
        expect(text).toBe('one two three four…');
    });
});

describe('truncate', () => {
    test('leaves short text alone', () => {
        expect(truncate('short', 10)).toBe('short');
    });

    test('never splits an emoji in half', () => {
        const out = truncate('ab😀😀😀😀😀😀', 4);

        expect(out).toBe('ab…');
        expect(out).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    });
});

describe('isOnlyLinkText', () => {
    test.each([
        ['a lone link, like Hacker News\'s "Comments"', '<a href="https://news.ycombinator.com/item?id=1">Comments</a>', true],
        ['a link wrapped in a paragraph', '<p> <a href="/x">Article URL</a>&nbsp;</p>', true],
        [
            "hnrss.org's labels and counts",
            '<p>Article URL: <a href="https://e.x/a">https://e.x/a</a></p><p>Comments URL: <a href="https://e.x/c">https://e.x/c</a></p><p>Points: 12</p><p># Comments: 3</p>',
            true,
        ],
        ['an Ask HN post with its own text', '<p>Has anyone tried this?</p><p>Points: 12</p>', false],
        ['text with a link inside it', '<p>Read <a href="/x">this post</a> first.</p>', false],
        ['plain text', 'A poem', false],
        ['nothing', '', false],
        ['a link with no text', '<a href="/x"></a>', false],
    ])('%s → %p', (_name, html, expected) => {
        expect(isOnlyLinkText(html)).toBe(expected);
    });
});

describe('excerpt', () => {
    const sentence = (words: number, end = '.') => `${Array.from({ length: words }, (_, i) => (i === 0 ? 'Word' : `word${i}`)).join(' ')}${end}`;

    test.each([
        ['"The post … first appeared on …" (Quanta)', 'A real summary. The post Why Cells Divide first appeared on Quanta Magazine.'],
        ['"The article … appeared first on …" (Colossal)', 'A real summary. The article Nan Goldin on the Streets appeared first on Colossal.'],
        [
            "CSS-Tricks' sign-off",
            'A real summary. Why Cells Divide originally handwritten and published with love on CSS-Tricks. You should really get the newsletter as well.',
        ],
        ['a tag list', 'A real summary. Tags: datasette, sandboxing'],
        ['a trailing "more…"', 'A real summary. more…'],
        ['"Read the full article on" a domain', 'A real summary. Read the full article on nintendolife.com'],
        ["Nature's leading date and doi", 'Nature, Published online: 15 December 2026; doi:10.1038/d41586-026-01234-5 A real summary.'],
        ['a spoiler alert (Deadline)', 'SPOILER ALERT: This post spoils the ending of the film. A real summary.'],
        ['a spoiler notice (Variety)', 'The following story contains details from Episode 3 of “Show,” now streaming. A real summary.'],
        ['a spoiler alert and notice (Variety)', 'SPOILER ALERT: The following story contains details from Episode 3 of “Show,” now streaming. A real summary.'],
        ['a "contains major spoilers" notice', 'This article contains major spoilers for “Film,” now playing in theaters. A real summary.'],
        ['a closed live blog (the Guardian)', 'This live blog is now closed. Full report: A real summary.'],
        ['a newsletter label', 'In this week’s newsletter: A real summary.'],
        ['an edition intro (MIT Technology Review)', 'This is today’s edition of The Download, our weekday newsletter about technology. A real summary.'],
        ['a newsletter intro (The Verge)', 'This is Optimizer, a weekly newsletter from our senior reviewer. A real summary.'],
        ['a newsletter welcome (Fast Company)', 'Welcome to AI Decoded, our weekly newsletter on the news in AI. A real summary.'],
        ['a byline up to its date (NASA)', 'Written by Jane Doe, Planetary Scientist at the lab Earth planning date: Friday, Dec. 11, 2026 A real summary.'],
        ['a byline with a degree (NASA)', 'Written by Alex Jones, Ph.D. student at Imperial College London Dec. 18, 2026 A real summary.'],
        ['an "UPDATE:" label', 'UPDATE: A real summary.'],
    ])('drops %s', (_, text) => {
        expect(excerpt(text, 300)).toBe('A real summary.');
    });

    test('does not end a sentence after a title or an initial', () => {
        const text = `${sentence(20)} The bill passed after state Gov. Josh Green and J.K. Rowling spoke in the U.S. capital on Monday afternoon. ${sentence(30)}`;

        expect(excerpt(text, 300)).toEndWith('Monday afternoon.');
    });

    test('does not end a summary at an initial like "J.K." when the limit falls in that sentence', () => {
        const text = `${sentence(36)} The film was written by J.K. Rowling and her longtime collaborator for the studio. ${sentence(30)}`;

        expect(excerpt(text, 300)).not.toEndWith('J.K.');
        expect(excerpt(text, 300)).toEndWith('word35.');
    });

    test.each([
        ['EXCLUSIVE: Netflix has picked up the series.', 'Netflix has picked up the series.'],
        ['UPDATED, 1:05 PM: The studio confirmed the date.', 'The studio confirmed the date.'],
        ['BREAKING: The vote passed.', 'The vote passed.'],
        ['UPDATED with statement: The studio confirmed the date.', 'The studio confirmed the date.'],
        ['by Maria Popova. Yes, you could put a continent in a poem.', 'Yes, you could put a continent in a poem.'],
    ])('drops the leading label or byline in "%s"', (text, expected) => {
        expect(excerpt(text, 300)).toBe(expected);
    });

    test.each([
        'Exclusive deals are back this week.',
        'by Tuesday. We will know more.',
        'Opinion polls show a close race.',
        'By the sea. A quiet town waits.',
        'This article contains 12 recipes for winter.',
        'Welcome to the new season of the show.',
        'Written by hand, the letter took a week.',
        'In this series, we train agents to work together.',
        'Update your apps today. The fix is out.',
        'This is the newsletter story everyone missed.',
        'This article contains details about the new pricing, which takes effect in March.',
        'This story includes details about the settlement.',
        'Written by hand on Dec 3, 2025, the letter took a week to reach the king.',
        'Written by our CTO, this post explains the outage. On Dec. 11, 2026 our database failed for two hours.',
    ])('keeps "%s" whole', (text) => {
        expect(excerpt(text, 300)).toBe(text);
    });

    test('a long run of capitals stays fast', () => {
        const started = performance.now();

        excerpt('EXCLUSIVE'.repeat(11_000), 300);
        expect(performance.now() - started).toBeLessThan(50);
    });

    test.each(['Written by x, ', 'This is x, our ', 'Welcome to x '])('a long run of near-miss notices ("%s…") stays fast', (fragment) => {
        const started = performance.now();

        excerpt(fragment.repeat(4_000), 300);
        expect(performance.now() - started).toBeLessThan(50);
    });

    test('leaves short text alone, even a two-word subtitle', () => {
        expect(excerpt('A poem', 300)).toBe('A poem');
    });

    test.each([
        ['the WordPress "appeared first on" line', 'A real summary. The post Hello World appeared first on Example Blog.'],
        ['a bracketed ellipsis', 'A real summary. […]'],
        ['a bracketed three-dot ellipsis', 'A real summary. [...]'],
        ['"Continue reading" with its arrow', 'A real summary. Continue reading →'],
        ['"Continue reading on Medium"', 'A real summary. Continue reading on Medium »'],
        ['"Read more"', 'A real summary. Read more'],
    ])('strips %s', (_name, text) => {
        expect(excerpt(text, 300)).toBe('A real summary.');
    });

    test.each([
        [
            '"the post" inside a real sentence',
            'I wrote the post last week about cats and dogs and it was great. The post Cats appeared first on Blog.',
            'I wrote the post last week about cats and dogs and it was great.',
        ],
        ['"read more" ending a sentence of its own', 'Ten tips that help you read more', 'Ten tips that help you read more'],
        ['"continue reading" inside a sentence', 'How we continue reading the logs at scale', 'How we continue reading the logs at scale'],
        ['a site name with dots', 'A real summary. The post Hello appeared first on web.dev.', 'A real summary.'],
    ])('keeps real text: %s', (_name, text, expected) => {
        expect(excerpt(text, 300)).toBe(expected);
    });

    test('long runs of spaces stay fast', () => {
        const started = performance.now();

        expect(excerpt(`${' '.repeat(50_000)}x${' '.repeat(50_000)}`, 300)).toBe('x');
        expect(performance.now() - started).toBeLessThan(200);
    });

    test('a source cut ("...") keeps only the whole sentences before it', () => {
        const whole = `${sentence(12)} ${sentence(12)}`;

        expect(excerpt(`${whole} And then the feed stopped mid...`, 300)).toBe(whole);
    });

    test('a short source cut keeps the text and marks it with one "…"', () => {
        expect(excerpt('The feed stopped mid...', 300)).toBe('The feed stopped mid…');
    });

    test('ends long text at the last whole sentence that fits', () => {
        const first = sentence(20);
        const second = sentence(20);
        const out = excerpt(`${first} ${second} ${sentence(40)}`, 300);

        expect(out).toBe(`${first} ${second}`);
        expect(out.length).toBeLessThanOrEqual(300);
    });

    test('does not end a sentence at "e.g."', () => {
        const text = `Some tools, e.g. the parser, ${sentence(18)} ${sentence(60)}`;

        expect(excerpt(text, 300)).toBe(`Some tools, e.g. the parser, ${sentence(18)}`);
    });

    test('falls back to a word cut when the whole sentences that fit are too short', () => {
        const out = excerpt(`Hi. ${sentence(80)}`, 300);

        expect(out.startsWith('Hi. Word word1')).toBe(true);
        expect(out.endsWith('…')).toBe(true);
        expect(out.length).toBeLessThanOrEqual(300);
    });

    test('returns "" for nothing', () => {
        expect(excerpt('', 300)).toBe('');
    });
});

describe('excerpt and a bracketed cut', () => {
    test('a "[…]" in mid-sentence is where the feed cut: the broken sentence goes', () => {
        const whole = 'The warning light popped up as I pulled into the garage, and I shut off the engine without a second thought about any of it at all.';

        expect(excerpt(`${whole} An hour and a half later, I came back to […]`, 300)).toBe(whole);
    });

    test('a short text cut mid-sentence with "[…]" is marked as cut', () => {
        expect(excerpt('An hour and a half later, I came back to […]', 300)).toBe('An hour and a half later, I came back to…');
    });

    test('a "[...]" after the feed\'s "Read more" link goes with it', () => {
        expect(excerpt('Some sentence here. Read more [...]', 300)).toBe('Some sentence here.');
        expect(excerpt('Some sentence here. Continue reading [...]', 300)).toBe('Some sentence here.');
    });

    test('a "[…]" after a sentence ending in another script or a closing guillemet only marks the excerpt', () => {
        expect(excerpt('日本の首相は辞任した。[…]', 300)).toBe('日本の首相は辞任した。');
        expect(excerpt('Il a dit «non» […]', 300)).toBe('Il a dit «non»');
    });

    test('a "[…]" after a whole sentence only marks the excerpt', () => {
        expect(excerpt('A real summary. […]', 300)).toBe('A real summary.');
    });

    test('a "[…]" after a quoted title and a comma is a cut, though a quote mark comes last (Variety)', () => {
        const whole = 'Justin Timberlake was caught off guard when he learned that she had written about it in her 2023 memoir “The Woman in Me.”';

        expect(excerpt(`${whole} In the third episode of the docuseries about his life, “Timberlake,” […]`, 300)).toBe(whole);
    });
});

describe('htmlToSummaryText', () => {
    const STANDFIRST = 'Walkers on the Cairngorm plateau find the old drove roads still shape the landscape around them';

    test('skips a short kicker before the opening', () => {
        expect(htmlToSummaryText('<p>Dual functionality</p><p>After Nintendo released the update, players found more.</p>')).toStartWith(
            'After Nintendo released',
        );
    });

    test('leaves headings out', () => {
        expect(htmlToSummaryText('<p>Intro sentence here.</p><h2>Token Pass</h2><p>More text.</p>')).not.toContain('Token Pass');
    });

    test('a long first paragraph (a standfirst) stands alone', () => {
        expect(htmlToSummaryText(`<p>${STANDFIRST}</p><p>Through purple heather we climbed.</p>`)).toBe(`${STANDFIRST}.`);
    });

    test('a standfirst ending in a colon introduces what follows: it ends in "…", not ":."', () => {
        const lead = 'Gergely is frustrated at those that entered his essay competition and used AI anyway. He goes on to say:';

        expect(htmlToSummaryText(`<p>${lead}</p><blockquote><p>A quote.</p></blockquote>`)).toBe(`${lead.slice(0, -1)}…`);
    });

    test('leaves out lists of navigation links', () => {
        expect(htmlToSummaryText('<ul><li><a href="#">Latest table</a></li><li><a href="#">Top scorers</a></li></ul><p>Match report text.</p>')).toBe(
            'Match report text.',
        );
    });

    test('keeps short paragraphs that read as sentences together', () => {
        expect(htmlToSummaryText('<p>Short one.</p><p>Second sentence.</p>')).toBe('Short one. Second sentence.');
    });

    test('plain text passes through', () => {
        expect(htmlToSummaryText('Just a sentence with no markup.')).toBe('Just a sentence with no markup.');
    });

    test('deeply nested lists around a lot of text stay fast (a hostile feed)', () => {
        const html = `${'<ul><li>'.repeat(3_000)}${'x '.repeat(250_000)}${'</li></ul>'.repeat(3_000)}`;
        const started = performance.now();

        expect(htmlToSummaryText(html)).toStartWith('x x');
        expect(performance.now() - started).toBeLessThan(500);
    });

    test("skips opening paragraphs that are an editor's note in italics", () => {
        const notes =
            '<p><em>Welcome to</em> AI Decoded<em>, our weekly newsletter. I’m Jane Doe, a writer.</em></p><p><em>Sign up to receive this newsletter</em> <a href="/n"><em>here</em></a><em>.</em></p>';

        expect(htmlToSummaryText(`${notes}<p>The real story starts here.</p>`)).toBe('The real story starts here.');
    });

    test('keeps an italic standfirst with no note words', () => {
        expect(htmlToSummaryText('<p><em>A quiet town on the coast waits for the storm to pass.</em></p><p>Residents boarded up windows.</p>')).toStartWith(
            'A quiet town',
        );
    });

    test('keeps a paragraph that mentions newsletters in roman type', () => {
        expect(htmlToSummaryText('<p>After writers moved to newsletters, the platforms changed.</p><p>More.</p>')).toStartWith('After writers');
    });

    test('never skips the last block', () => {
        expect(htmlToSummaryText('<p><em>This first appeared in our newsletter.</em></p>')).toBe('This first appeared in our newsletter.');
    });

    test('a long run of captioned pictures and notes stays fast (a hostile feed)', () => {
        const picture = '<figure><img src="a.jpg"><figcaption>Photo</figcaption></figure>';
        const html = `${picture.repeat(2_000)}${'<p><em>Sign up for our newsletter.</em></p>'.repeat(2_000)}<p>The story.</p>`;
        const started = performance.now();

        expect(htmlToSummaryText(html)).toBe('The story.');
        expect(performance.now() - started).toBeLessThan(500);
    });
});

describe('openingNote', () => {
    test('returns the italic note that opens the content, past a captioned picture', () => {
        const html = '<figure><img src="a.jpg"><figcaption>Photo</figcaption></figure><p><em>Sign up for our newsletter.</em></p><p>The story.</p>';

        expect(openingNote(html)).toBe('Sign up for our newsletter.');
    });

    test('finds no note in content nested deeper than the limit, and does not throw (a hostile feed)', () => {
        expect(openingNote(`${'<div>'.repeat(50_000)}<p><em>Sign up for our newsletter.</em></p>`)).toBe('');
    });
});
