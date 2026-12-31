import { describe, expect, test } from 'bun:test';
import { DomUtils, parseDocument } from 'htmlparser2';
import { cleanArticle, findRepeatedBlocks } from '../../../src/lib/feed/article-cleanup';
import { fingerprint } from '../../../src/lib/feed/repeats';
import { excerpt } from '../../../src/lib/feed/text';
import { quickestMs } from '../../helpers/timing';

const BODY = '<p>The article itself, a whole paragraph of it.</p>';
const MORE = '<p>And then the article goes on with another paragraph.</p>';

function clean(html: string, articleUrl: string | null = null, repeatedBlocks: ReadonlySet<string> = new Set()): string {
    const document = parseDocument(html);

    cleanArticle(document, { articleUrl, repeatedBlocks });

    return DomUtils.getOuterHTML(document);
}

describe('cleanArticle: the end of the article', () => {
    test('drops "The post … appeared first on …"', () => {
        expect(clean(`${BODY}<p>The post <a href="/p">Why Cells Divide</a> appeared first on <a href="/">Quanta Magazine</a>.</p>`)).toBe(BODY);
    });

    test.each(['Read more', 'Continue reading…', 'Keep reading', '[Read the full story at The Verge.]', 'more…'])('drops a trailing "%s" link', (label) => {
        expect(clean(`${BODY}<p><a href="https://e.x/p">${label}</a></p>`)).toBe(BODY);
    });

    test('drops "Read full article" and the "Comments" after it (Ars Technica)', () => {
        expect(clean(`${BODY}<p><a href="/p">Read full article</a></p><p><a href="/p#comments">Comments</a></p>`)).toBe(BODY);
    });

    test('drops "This story was originally featured on …"', () => {
        expect(clean(`${BODY}<p>This story was originally featured on <a href="https://fortune.com/x">Fortune.com</a></p>`)).toBe(BODY);
    });

    test('drops a Medium sign-off, a tag list and a forum link, looking inside a wrapping <div>', () => {
        const medium =
            '<p><a href="/p">On kawaii</a> was originally published in <a href="/c">UX Collective</a> on Medium, where people are continuing the conversation by highlighting and responding to this story.</p>';

        expect(clean(`<div>${BODY}${medium}<p>Tags: css, layout</p><p><a href="/f">Discuss this article in our forums</a></p></div>`)).toBe(
            `<div>${BODY}</div>`,
        );
    });

    test('drops a "This article, … first appeared on …" sign-off, its forum line and a one-tag line (MacRumors)', () => {
        const signOff =
            '<p>This article, "<a href="/a">Title</a>" first appeared on <a href="/">Site.com</a><br><br><a href="/f">Discuss this article</a> in our forums</p>';

        expect(clean(`${BODY}${MORE}<div>Tag: <a href="/t">Adobe</a></div>${signOff}`)).toBe(`${BODY}${MORE}`);
    });

    test('drops "The article … appeared first on …"', () => {
        expect(clean(`${BODY}<p>The article <a href="/a">Title</a> appeared first on <a href="/">Site</a>.</p>`)).toBe(BODY);
    });

    test('keeps a closing paragraph that only says where an article first appeared', () => {
        const html = `${BODY}${MORE}<p>The article that first appeared on the agency site was later corrected.</p>`;

        expect(clean(html)).toBe(html);
    });

    test('keeps a closing sentence with a link in it', () => {
        const html = `${BODY}<p>See <a href="#">our guide</a> for more.</p>`;

        expect(clean(html)).toBe(html);
    });

    test('keeps a "Read more" link in the middle of the article', () => {
        const html = `<p><a href="/x">Read more</a></p>${BODY}`;

        expect(clean(html)).toBe(html);
    });

    test('removes at most four blocks from the end', () => {
        const more = '<p><a href="/p">Read more</a></p>';

        expect(clean(`${BODY}${more.repeat(6)}`)).toBe(`${BODY}${more.repeat(2)}`);
    });

    test('never empties an article: a lone "Read more" link, or one around an image, stays', () => {
        const lone = '<p><a href="/p">Read more</a></p>';
        const image = `${BODY}<p><a href="/p"><img src="/i.jpg"> Read more</a></p>`;

        expect(clean(lone)).toBe(lone);
        expect(clean(image)).toBe(image);
    });

    test('deeply nested blocks around a lot of text stay fast, and keep their text (a hostile feed)', () => {
        const html = `${'<div>'.repeat(2_000)}${'y '.repeat(100_000)}${'</div>'.repeat(2_000)}`;

        expect(clean(html)).toContain('y y');
        expect(quickestMs(() => clean(html))).toBeLessThan(100);
    });

    test('a long block of "Read more" stays fast', () => {
        const html = `<p>${'Read more '.repeat(10_000)}</p>`;

        expect(quickestMs(() => clean(html))).toBeLessThan(50);
    });
});

describe("cleanArticle: the sign-off a feed adds to every item's end", () => {
    const URL_ = 'https://site.example/almonds/';

    test('drops a closing paragraph that is only a link back to the article (Minimalist Baker)', () => {
        expect(clean(`${BODY}<p><a href="${URL_}">Cocoa Almonds from Site →</a></p>`, URL_)).toBe(BODY);
    });

    test("drops a closing note that links to the article and to the site's home, and the rule above it (CSS-Tricks)", () => {
        const note = `<hr /><p><small><a href="${URL_}">Cocoa Almonds</a> originally published with love on <a href="https://site.example/">Site</a>. Get <a href="https://site.example/news/">the newsletter</a>.</small></p>`;

        expect(clean(`${BODY}${note}`, URL_)).toBe(BODY);
    });

    test('keeps a closing paragraph whose sentence links to the article itself (Martin Fowler)', () => {
        const html = `${BODY}<p>The series goes on with <a href="${URL_}">a post on presentations</a>, out next week.</p>`;

        expect(clean(html, URL_)).toBe(html);
    });

    test('drops a closing "more…" that links nowhere (9to5Mac)', () => {
        expect(clean(`${BODY}<p>more…</p>`)).toBe(BODY);
    });

    test('drops "This article was originally published on <site>" glued to the end of the text (Mongabay)', () => {
        expect(clean(`The excerpt runs on…This article was originally published on <a href="${URL_}">Mongabay</a>`, URL_)).toBe(clean('The excerpt runs on…'));
        expect(clean('<p>It ends here. This story was originally published on <a href="https://grist.example/x">Grist</a></p>')).toBe('<p>It ends here.</p>');
    });

    test('drops the glued sign-off when it is stuck to the last word, with no space (Mongabay)', () => {
        expect(clean(`<p>Image courtesy of AP</p>Banner image courtesy of APThis article was originally published on <a href="${URL_}">Mongabay</a>`, URL_)).toBe(
            '<p>Image courtesy of AP</p>Banner image courtesy of AP',
        );
    });

    test('keeps a loose link to the article that ends a sentence of loose text', () => {
        const html = `The full story ran <a href="${URL_}">on our site</a>`;

        expect(clean(html, URL_)).toBe(html);
    });

    test('keeps a closing sentence about where something else was published', () => {
        const study = '<p>The study was published in <a href="https://nature.example/x">Nature</a></p>';
        const blog = `${BODY}<p>That is according to the blog post published on <a href="https://a.example/b">its site</a></p>`;

        expect(clean(study)).toBe(study);
        expect(clean(blog)).toBe(blog);
    });

    test('drops closing "Label: link" lines (MacRumors)', () => {
        const lines =
            '<div>Related Roundup: <a href="/r">iPad mini</a></div><div>Buyer\'s Guide: <a href="/g">iPad Mini (Buy Now)</a></div><div>Related Forum: <a href="/f">iPad</a></div>';

        expect(clean(`${BODY}${lines}`)).toBe(BODY);
    });

    test('drops four "Label: link" lines under the "first appeared on" sign-off below them (MacRumors as sent)', () => {
        const lines =
            '<div>Related Roundup: <a href="/r">iPad mini</a></div><div>Tag: <a href="/t">OLED</a></div><div>Buyer\'s Guide: <a href="/g">iPad Mini</a></div><div>Related Forum: <a href="/f">iPad</a></div>';
        const signOff = '<p>This article, "<a href="/a">Title</a>" first appeared on <a href="/">MacRumors.com</a></p>';

        expect(clean(`${BODY}${MORE}${lines}${signOff}`)).toBe(`${BODY}${MORE}`);
    });

    test("drops Hacker News's closing link and count lines", () => {
        const lines =
            '<p>Article URL: <a href="https://w.example/p">https://w.example/p</a></p><p>Comments URL: <a href="https://news.example/item?id=1">https://news.example/item?id=1</a></p><p>Points: 873</p><p># Comments: 191</p>';

        expect(clean(`${BODY}${lines}`)).toBe(BODY);
    });

    test('keeps a closing label line with words after its link, and a closing count that is the article\'s own', () => {
        const sentence = `${BODY}<p>Read the report: <a href="/r">here</a>, and tell us what you think.</p>`;
        const calories = `${BODY}<p>Calories: 250</p>`;

        expect(clean(sentence)).toBe(sentence);
        expect(clean(calories)).toBe(calories);
    });
});

describe('cleanArticle: a byline the header already shows, and a journal\'s dateline', () => {
    const byAuthor = (html: string, author: string | null) => {
        const document = parseDocument(html);

        cleanArticle(document, { author });

        return DomUtils.getOuterHTML(document);
    };

    test('drops a byline at the start that names the author the header shows, also after a lead picture (DEV)', () => {
        const picture = '<figure><img src="https://e.x/lead.jpg" alt="A dry riverbed"></figure>';

        expect(byAuthor(`<p>By Marianne Lavelle</p>${BODY}${MORE}`, 'Marianne Lavelle')).toBe(`${BODY}${MORE}`);
        expect(byAuthor(`${picture}<p>By Lee Hedgepeth and Jane Doe.</p>${BODY}`, 'Lee Hedgepeth, Jane Doe')).toBe(`${picture}${BODY}`);
    });

    test("drops it right under the feed's standfirst too (Inside Climate News)", () => {
        const standfirst = '<p><span>Docket 33709 was supposed to let citizens weigh in. Most Alabamians have never heard of it.</span></p>';

        expect(byAuthor(`${standfirst}<p>By Lee Hedgepeth</p>${BODY}`, 'Lee Hedgepeth')).toBe(`${standfirst}${BODY}`);
    });

    test('keeps a byline when the item has no author or another one: it is then the only credit', () => {
        const html = `<p>By Marianne Lavelle</p>${BODY}${MORE}`;

        expect(byAuthor(html, null)).toBe(html);
        expect(byAuthor(html, 'Inside Climate News')).toBe(html);
        expect(byAuthor(html, 'Mari')).toBe(html);
    });

    test('keeps a sentence that starts with "By", a byline later in the article, and a heading', () => {
        const sentence = `<p>By the sea, the town keeps its old harbour.</p>${BODY}`;
        const later = `${BODY}${MORE}<p>By Marianne Lavelle</p><p>And the article goes on past the byline of the story it links.</p>`;
        const heading = `<h2>By Marianne Lavelle</h2>${BODY}`;

        expect(byAuthor(sentence, 'Marianne Lavelle')).toBe(sentence);
        expect(byAuthor(later, 'Marianne Lavelle')).toBe(later);
        expect(byAuthor(heading, 'Marianne Lavelle')).toBe(heading);
    });

    test("drops a journal's dateline line at the start (Nature)", () => {
        expect(clean(`<p>Nature, Published online: 17 December 2026; <a href="https://doi.org/x">doi:10.1038/d41586-026-0</a></p>${BODY}`)).toBe(BODY);
    });
});

describe('cleanArticle: related links', () => {
    const links = (count: number) => Array.from({ length: count }, (_, index) => `<li><a href="/r${index}">Related story ${index}</a></li>`).join('');

    test('drops a "Related Content:" list at the end', () => {
        expect(clean(`${BODY}${MORE}<p>Related Content:</p><ul>${links(6)}</ul>`)).toBe(`${BODY}${MORE}`);
    });

    describe('a "Related Content:" heading over paragraphs that are each one link (Open Culture)', () => {
        const PROSE = `${BODY}${MORE}<p>A third paragraph keeps the related links well under a third of the article, as most articles do.</p>`;
        const HEADING = '<p><strong>Related Content:</strong></p>';
        const lines = (count: number) => Array.from({ length: count }, (_, index) => `<p><a href="/r${index}">Related title ${index}</a></p>`).join('');

        test('drops the heading and the link paragraphs', () => {
            expect(clean(`${PROSE}${HEADING}${lines(4)}`)).toBe(PROSE);
        });

        test('keeps the author bio after the run', () => {
            const bio = '<p>Jane Doe is a writer based in Durham.</p>';

            expect(clean(`${PROSE}${HEADING}${lines(4)}${bio}`)).toBe(`${PROSE}${bio}`);
        });

        test('counts a link whose text is in <em> as a link paragraph', () => {
            expect(clean(`${PROSE}${HEADING}<p><a href="/a"><em>One</em></a></p><p><em><a href="/b">Two</a></em></p>`)).toBe(PROSE);
        });

        test('stops the run at a paragraph with words outside its link', () => {
            const sentence = '<p>See <a href="/s">this guide</a> for more.</p>';

            expect(clean(`${PROSE}${HEADING}${lines(2)}${sentence}`)).toBe(`${PROSE}${sentence}`);
        });

        test('keeps one-link paragraphs under a heading that is not a related heading', () => {
            const html = `${PROSE}<p><strong>Sources:</strong></p>${lines(4)}<p>Jane Doe is a writer based in Durham.</p>`;

            expect(clean(html)).toBe(html);
        });

        test('keeps a related heading over a single link paragraph', () => {
            const html = `${PROSE}${HEADING}${lines(1)}<p>Jane Doe is a writer based in Durham.</p>`;

            expect(clean(html)).toBe(html);
        });

        test('keeps a related run that is more than 30% of the article', () => {
            const html = `<p>A short article.</p><p>Two sentences long.</p>${HEADING}${lines(6)}<p>Jane Doe is a writer based in Durham.</p>`;

            expect(clean(html)).toBe(html);
        });

        test('keeps related runs that are together more than 30% of the article, though each is less (a roundup)', () => {
            const section = (n: number) => `<p>Section ${n} of the roundup, with a sentence of its own.</p>${HEADING}${lines(3)}`;
            const html = [1, 2, 3].map(section).join('');

            expect(clean(html)).toBe(html);
        });

        test('drops 30,000 small runs under a third of a long article quickly (one pass, not one removal each)', () => {
            const runs = Array.from({ length: 30_000 }, () => `<p>Related:</p>${lines(2)}`).join('');
            const html = `<p>${'Prose of the article itself, long enough to dwarf the runs. '.repeat(60_000)}</p>${runs}`;

            expect(clean(html)).not.toContain('Related');
            expect(quickestMs(() => clean(html))).toBeLessThan(900);
        }, 20_000);
    });

    test('drops a closing list whose every item starts with a link (PC Gamer)', () => {
        const list = '<ul><li><a href="/a">Best RPGs</a>: Grand adventures</li><li><a href="/b">Best co-op games</a>: Better together</li></ul>';

        expect(clean(`${BODY}${list}`)).toBe(BODY);
    });

    test('drops a closing block of <br> lines that each start with a link, image and all (PC Gamer)', () => {
        const footer =
            '<div><a><figure><img src="/promo.jpg"></figure></a><p><a href="/a"><strong>2027 games</strong></a>: All the upcoming games<br><a href="/b"><strong>Best PC games</strong></a>: Our all-time favorites</p></div>';

        expect(clean(`${BODY}${footer}`)).toBe(BODY);
    });

    test('a closing link list may open with one label line', () => {
        const footer =
            '<div><span>Grand Theft Auto 6</span><p><a href="/a">GTA 6 guide</a>: One-stop info shop<br><a href="/b">GTA 6 cars</a>: The fastest<br><a href="/c">Criminal profiles</a>: Honor system</p></div>';

        expect(clean(`${BODY}${footer}`)).toBe(BODY);
        expect(clean(`${BODY}<p>Two sources:<br><a href="/a">One</a><br><a href="/b">Two</a></p>`)).toBe(
            `${BODY}<p>Two sources:<br><a href="/a">One</a><br><a href="/b">Two</a></p>`,
        );
    });

    test('drops a promo link list with images even under a heading, then the heading left with nothing under it', () => {
        const footer = '<div><figure><img src="/promo.jpg"></figure><p><a href="/a">GTA 6 guide</a>: Info<br><a href="/b">GTA 6 cars</a>: Fast</p></div>';

        expect(clean(`${BODY}<h2>Kwizly poll: How many games did you finish this year?</h2>${footer}`)).toBe(BODY);
    });

    test('keeps a closing list that a line ending in a colon introduces, however long the line', () => {
        for (const intro of ['Version 2.0 is out today, and it is the biggest release we have made. Get it for your system:', 'Here are the best things I read this week, from all over the web:']) {
            const html = `${BODY}${MORE}<p>${intro}</p><ul>${links(3)}</ul>`;

            expect(clean(html)).toBe(html);
        }

        // "Related:" introduces one too, but not the author's.
        expect(clean(`${BODY}${MORE}<p>Related:</p><ul>${links(3)}</ul>`)).toBe(`${BODY}${MORE}`);
    });

    test('drops a closing list under a line that invites to more of the site', () => {
        for (const invitation of ['Follow us on social media so you never miss a story:', 'If you liked this, you might also enjoy these from our archive:', 'Subscribe to one of our newsletters for more like this:'])
            expect(clean(`${BODY}${MORE}<p>${invitation}</p><ul>${links(3)}</ul>`)).not.toContain('<ul>');
    });

    test('drops a link list before the article starts', () => {
        expect(clean(`<ul>${links(4)}</ul>${BODY}${MORE}`)).toBe(`${BODY}${MORE}`);
    });

    test('drops "Read:" and "Related:" lines that are only a link, anywhere', () => {
        expect(clean(`${BODY}<p>Read: <a href="/m">The wrath of Stephen Miller</a></p>${MORE}<p>Related: <a href="/r">A story</a></p>${BODY}`)).toBe(
            `${BODY}${MORE}${BODY}`,
        );
    });

    test('keeps a closing link list under its own heading (References, Further Reading)', () => {
        const html = `${BODY}<h3>References</h3><ul>${links(4)}</ul>`;

        expect(clean(html)).toBe(html);
        expect(clean(`${BODY}<p><strong>Further Reading</strong></p><ul>${links(4)}</ul>`)).toBe(
            `${BODY}<p><strong>Further Reading</strong></p><ul>${links(4)}</ul>`,
        );
    });

    test("keeps the author's closing paragraph of links: a sentence, a reference list, two links", () => {
        for (const last of [
            '<p><a href="/paper">Download the paper</a> and <a href="/data">the dataset</a>.</p>',
            '<p>[1]: <a href="https://a.example/x">https://a.example/x</a><br>[2]: <a href="https://b.example/y">https://b.example/y</a></p>',
            '<p><a href="/src">Source code</a> | <a href="/demo">Live demo</a></p>',
        ])
            expect(clean(`${BODY}${last}`)).toBe(`${BODY}${last}`);
    });

    test('drops a closing paragraph of three or more links and nothing else', () => {
        expect(clean(`${BODY}<p><a href="/a">One story</a> | <a href="/b">Another story</a> | <a href="/c">A third story</a></p>`)).toBe(BODY);
    });

    test('keeps an opening paragraph that cites its source with links', () => {
        const html = `<p>My comment on <a href="/a">The Web Is More Than Enough, by Paul Ford</a> - <a href="/hn">Hacker News</a>.</p>${BODY}`;

        expect(clean(html)).toBe(html);
    });

    test('keeps a link list in the middle of the article', () => {
        const html = `${BODY}<ul>${links(4)}</ul>${BODY}`;

        expect(clean(html)).toBe(html);
    });

    test('keeps a "Read the report:" line with text after its link', () => {
        const html = `${BODY}<p>Read the report: <a href="/r">the findings</a> and the response.</p>${BODY}`;

        expect(clean(html)).toBe(html);
    });
});

describe('cleanArticle: clutter', () => {
    test.each(['Advertisement', 'Print article Share', 'Share', 'Sponsored', 'Copy CodeCopiedUse a different Browser'])('drops a "%s" line', (line) => {
        expect(clean(`${BODY}<div>${line}</div>${MORE}`)).toBe(`${BODY}${MORE}`);
    });

    test('keeps a clutter word inside a sentence or as a step of a list', () => {
        const sentence = `<p>To send it, tap <span>Share</span> and pick a contact.</p>${BODY}`;
        const steps = `<ol><li>Open the photo</li><li>Share</li><li>Pick a contact</li></ol>${BODY}`;

        expect(clean(sentence)).toBe(sentence);
        expect(clean(steps)).toBe(steps);
    });

    test('keeps a sentence that only starts like clutter', () => {
        const html = `${BODY}<p>Share your thoughts below.</p>${BODY}`;

        expect(clean(html)).toBe(html);
    });

    test('a paragraph repeated right after itself (a pull quote) appears once', () => {
        const quote = '<p>Writing is the only way I know to think clearly.</p>';

        expect(clean(`${BODY}${quote}${quote}${BODY}`)).toBe(`${BODY}${quote}${BODY}`);
    });

    test('a heading that only links to itself loses the link', () => {
        expect(clean(`<h2><a href="#before-you-begin">Before you begin</a></h2>${BODY}`)).toBe(`<h2>Before you begin</h2>${BODY}`);
        expect(clean(`<h2><a href="https://e.x/post#setup">Setup</a></h2>${BODY}`, 'https://e.x/post')).toBe(`<h2>Setup</h2>${BODY}`);
    });

    test('a heading that links elsewhere keeps its link', () => {
        const html = `<h2><a href="https://other.example/">Elsewhere</a></h2>${BODY}`;

        expect(clean(html, 'https://e.x/post')).toBe(html);
    });
});

describe('blocks a feed repeats in every article', () => {
    const FOOTER = '<p>Support our newsroom: become a member for as little as $5 a month.</p>';
    const article = (index: number) =>
        `<p>Article number ${index} opens with its own story.</p><p>Then article ${index} goes on, at some length this time.</p>${FOOTER}`;

    test('a block most articles share is found', () => {
        expect(findRepeatedBlocks([1, 2, 3, 4, 5].map(article))).toEqual([fingerprint('Support our newsroom: become a member for as little as $5 a month.')]);
    });

    test('section headings every article shares are not repeated blocks (a recipe feed)', () => {
        const recipes = [1, 2, 3, 4].map(
            (index) =>
                `<p>Recipe ${index} is a weeknight dinner worth making.</p><h3>Ingredients</h3><ul><li>Item ${index}</li></ul><p><strong>Notes</strong></p><p>Keeps for ${index} days.</p>`,
        );

        expect(findRepeatedBlocks(recipes)).toEqual([]);
    });

    test("two articles can't show a pattern", () => {
        expect(findRepeatedBlocks([article(1), article(2)])).toEqual([]);
    });

    test('a block in only 2 of 6 articles is not repeated', () => {
        const articles = [1, 2, 3, 4, 5, 6].map((index) => `<p>Article number ${index} opens with its own story.</p>${index <= 2 ? FOOTER : ''}`);

        expect(findRepeatedBlocks(articles)).toEqual([]);
    });

    test('cleanArticle drops a repeated block near either edge', () => {
        const repeated = new Set(findRepeatedBlocks([1, 2, 3, 4, 5].map(article)));

        const rest = '<p>Article number 9 opens with its own story.</p><p>Then article 9 goes on, at some length this time.</p>';

        expect(clean(article(9), null, repeated)).toBe(rest);
        expect(clean(`${FOOTER}${rest}`, null, repeated)).toBe(rest);
    });

    test('only block elements count: an inline link every article ends with is not a block (Mongabay)', () => {
        const articles = [1, 2, 3, 4].map((index) => `Story ${index} text goes on…This article was originally published on <a href="/s${index}">Mongabay</a>`);

        expect(findRepeatedBlocks(articles)).toEqual([]);
    });

    test("a plea that ends with each article's own sign-off is a repeated block (Colossal)", () => {
        const story = (index: number, part: string) =>
            `<p>Story ${index}, ${part}: ${'the artist spent a decade photographing friends in the city and the work now hangs on billboards across nine cities, '.repeat(3)}</p>`;
        const plea = (index: number) =>
            `<p>Do stories like this matter to you? Become a <a href="/m">Member</a> today. The article <a href="/${index}">Title ${index}</a> appeared first on <a href="/">Site</a>.</p>`;
        const article = (index: number) => `${story(index, 'first')}${story(index, 'second')}${plea(index)}`;

        const repeated = findRepeatedBlocks([1, 2, 3, 4].map(article));

        expect(repeated).toHaveLength(1);
        expect(clean(article(1), null, new Set(repeated))).toBe(`${story(1, 'first')}${story(1, 'second')}`);
    });

    test('sign-off fragments in bulk are found and excerpted quickly', () => {
        const hostile = 'The post x appeared first on y. '.repeat(160);
        const html = `<p>Body.</p><p>${hostile}</p>`;

        expect(quickestMs(() => findRepeatedBlocks([html, html, html]))).toBeLessThan(20);
        expect(quickestMs(() => excerpt(hostile, 300))).toBeLessThan(20);
    });

    test('an article that is mostly repeated blocks is left whole', () => {
        const repeated = new Set([fingerprint('Support our newsroom: become a member for as little as $5 a month.')]);
        const html = `<p>Short.</p>${FOOTER}`;

        expect(clean(html, null, repeated)).toBe(html);
    });
});

describe('cleanArticle: link-dense edges', () => {
    const PROSE = '<p>The rover drove north for three days across the crater floor, stopping at each ridge to sample the rock.</p>';
    const NAV = '<div><a href="/missions">Missions</a> <a href="/rovers">Rovers</a> <a href="/images">Images</a> <a href="/about">About</a></div>';
    const links = (count: number) => Array.from({ length: count }, (_, i) => `<li><a href="/r${i}">Read number ${i}</a></li>`).join('');

    test('drops a nav block before the first paragraph', () => {
        expect(clean(`${NAV}${PROSE}${MORE}`)).toBe(`${PROSE}${MORE}`);
    });

    test('drops a labelled row of links before the article ("Subscribe here: …")', () => {
        const row = '<p>Subscribe here: <a href="/a">Apple Podcasts</a> | <a href="/s">Spotify</a> | <a href="/y">YouTube</a></p>';

        expect(clean(`${row}${PROSE}${MORE}`)).toBe(`${PROSE}${MORE}`);
    });

    test('drops a follow-us row after the last paragraph', () => {
        const row = '<p>Follow us: <a href="/x">X</a> <a href="/d">Discord</a> <a href="/n">Newsletter</a></p>';

        expect(clean(`${PROSE}${MORE}${row}`)).toBe(`${PROSE}${MORE}`);
    });

    test('keeps a newsletter roundup: one intro paragraph, then headed link lists', () => {
        const roundup = `${PROSE}<h3>Reads</h3><ul>${links(4)}</ul><h3>Tools</h3><ul>${links(4)}</ul>`;

        expect(clean(roundup)).toBe(roundup);
    });

    test('keeps a link list between two paragraphs', () => {
        const html = `${PROSE}<ul>${links(3)}</ul>${MORE}`;

        expect(clean(html)).toBe(html);
    });

    test('keeps a link-dense ending that is more than 30% of the article', () => {
        const html = `${PROSE}<p>Tools we used: ${Array.from({ length: 12 }, (_, i) => `<a href="/t${i}">Tool number ${i}</a>`).join(' ')}</p>`;

        expect(clean(html)).toBe(html);
    });

    test("keeps an author's closing sentence that cites three sources", () => {
        const closing =
            '<p>For more, read <a href="/a">the paper</a>, <a href="/b">its dataset</a> and <a href="/c">the rebuttal</a>, which together explain why the team changed its mind about the method.</p>';

        expect(clean(`${PROSE}${MORE}${closing}`)).toBe(`${PROSE}${MORE}${closing}`);
    });

    test('drops a section nav whose labels sit outside its links ("Explore This Section")', () => {
        const nav = '<div><span>Explore This Section</span><ul><li><a href="/h">Perseverance Home</a></li><li><a href="/o">Mission Overview</a></li><li><a href="/c">Rover Components</a></li><li><a href="/s">Mars Rock Samples</a></li></ul></div>';

        const body = `${PROSE}<p>Its arm then drilled a core from the softest layer, which the team will send home in 2031.</p>${MORE}`;

        expect(clean(`${nav}${body}`)).toBe(body);
    });

    test('keeps a row of linked images before the article (a gallery)', () => {
        const gallery =
            '<div class="gallery"><a href="/p0.jpg"><img src="/p0.jpg"></a><a href="/p1.jpg"><img src="/p1.jpg"></a><a href="/p2.jpg"><img src="/p2.jpg"></a></div>';

        expect(clean(`${gallery}${PROSE}${MORE}`)).toBe(`${gallery}${PROSE}${MORE}`);
    });

    test("keeps a link post's subject line: words between the links are the author's", () => {
        const subject = '<p><a href="/e">A great essay on compilers</a> by <a href="/j">Jane Doe</a> (via <a href="/b">Bob</a>)</p>';

        expect(clean(`${subject}${PROSE}${MORE}`)).toBe(`${subject}${PROSE}${MORE}`);
    });

    test("keeps an author's short sources line at the end", () => {
        const sources = '<p>Sources: <a href="/n">New York Times report</a>, <a href="/w">Washington Post analysis</a>, <a href="/r">Reuters wire</a>.</p>';

        expect(clean(`${PROSE}${MORE}${sources}`)).toBe(`${PROSE}${MORE}${sources}`);
    });

    test('drops two link rows in a row at the end: a short row is not a heading', () => {
        const rows =
            '<div><a href="/x">X</a> <a href="/d">Discord</a> <a href="/n">Newsletter</a></div><div><a href="/r">RSS</a> <a href="/m">Mastodon</a> <a href="/e">Email</a></div>';

        expect(clean(`${PROSE}${MORE}${rows}`)).toBe(`${PROSE}${MORE}`);
    });

    test('trims a 5,000-block article quickly', () => {
        const html = `${'<div><a href="/a">x</a> <a href="/b">y</a> <a href="/c">z</a></div>'.repeat(2500)}${PROSE.repeat(5)}${'<div><a href="/a">x</a> <a href="/b">y</a> <a href="/c">z</a></div>'.repeat(2500)}`;

        expect(quickestMs(() => clean(html))).toBeLessThan(200);
    });
});
