import { describe, expect, test } from 'bun:test';
import { excerpt, htmlToSummaryText, htmlToText, isOnlyLinkText, openingNote, truncate } from '../../../src/lib/feed/text';
import { quickestMs } from '../../helpers/timing';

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
        expect(htmlToText('in\u200Dside \u200Cwo\u200B\u200Drds\u200D, 1\u200C2')).toBe('inside words, 12');
    });

    // In these a joiner is part of the spelling, or of the picture.
    test.each([
        ['Persian', 'می\u200Cخواهم کتاب\u200Cها'],
        ['Hindi', 'क्\u200Dष और क्\u200C'],
        ['an emoji made of several', 'Ship it 👩🏽\u200D💻 ❤️\u200D🔥 🏃\u200D♂️'],
    ])('keeps the joiners of %s', (_what, text) => {
        expect(htmlToText(text)).toBe(text);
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
        const text = 'EXCLUSIVE'.repeat(11_000);

        expect(quickestMs(() => excerpt(text, 300))).toBeLessThan(50);
    });

    test.each(['Written by x, ', 'This is x, our ', 'Welcome to x '])('a long run of near-miss notices ("%s…") stays fast', (fragment) => {
        const text = fragment.repeat(4_000);

        expect(quickestMs(() => excerpt(text, 300))).toBeLessThan(50);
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

    test('a "[...]" the author put inside a quote goes when the summary ends there (Simon Willison)', () => {
        const quoted = 'Fifteen months later, it wrote more than 80% of the code that was merged, and I haven’t written a line of it by hand in over a year.';

        const rest = `When we started, ${'we planned six months ahead, '.repeat(8)}and then one.`;

        expect(excerpt(`${quoted} [...] ${rest}`, 200)).toBe(quoted);
        expect(excerpt(`${quoted} Then I came back to [...] ${rest}`, 200)).toBe(`${quoted} Then I came back to…`);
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

        expect(htmlToSummaryText(html)).toBe('The story.');
        expect(quickestMs(() => htmlToSummaryText(html))).toBeLessThan(1_000);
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
