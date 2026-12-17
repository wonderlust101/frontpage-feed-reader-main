import { describe, expect, test } from 'bun:test';
import { DomUtils, parseDocument } from 'htmlparser2';
import { cleanArticle } from '../../../src/lib/feed/article-cleanup';

const BODY = '<p>The article itself, a whole paragraph of it.</p>';

function clean(html: string): string {
    const document = parseDocument(html);

    cleanArticle(document);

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
        const medium = '<p><a href="/p">On kawaii</a> was originally published in <a href="/c">UX Collective</a> on Medium, where people are continuing the conversation by highlighting and responding to this story.</p>';

        expect(clean(`<div>${BODY}${medium}<p>Tags: css, layout</p><p><a href="/f">Discuss this article in our forums</a></p></div>`)).toBe(`<div>${BODY}</div>`);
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

    test('a long block of "Read more" stays fast', () => {
        const started = performance.now();

        clean(`<p>${'Read more '.repeat(10_000)}</p>`);
        expect(performance.now() - started).toBeLessThan(50);
    });
});
