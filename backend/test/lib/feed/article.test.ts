// Pulling the article out of a web page: what stays, what goes, and when a page gives no article.
import { describe, expect, test } from 'bun:test';
import { PARSE_MAX_CHARS, extractArticle } from '../../../src/lib/feed/article';
import { htmlToText } from '../../../src/lib/feed/sanitize';

const PAGE_URL = 'https://news.example/2026/12/the-story';

const PARAGRAPHS = Array.from({ length: 8 }, (_, index) => `<p>Paragraph ${index + 1} of the story goes on to explain what happened, who was there and why it matters to the people who read it.</p>`).join('');

// A news page: navigation, the article, a newsletter box, related links and a footer.
function page(article: string, extraHead = ''): string {
    return `<!doctype html><html><head><title>The story</title>${extraHead}</head><body>
        <header><nav><a href="/">Home</a> <a href="/world">World</a> <a href="/sport">Sport</a></nav></header>
        <main><article><h1>The story</h1>${article}</article></main>
        <aside class="newsletter"><p>Sign up for our newsletter</p></aside>
        <footer><p>Copyright News Example. All rights reserved.</p><a href="/privacy">Privacy</a></footer>
    </body></html>`;
}

describe('extractArticle', () => {
    test('keeps the article and drops the page around it', async () => {
        const article = await extractArticle(page(PARAGRAPHS), PAGE_URL, 'A short preview.');
        const text = htmlToText(article);

        expect(text).toContain('Paragraph 1 of the story');
        expect(text).toContain('Paragraph 8 of the story');
        expect(text).not.toContain('Sign up for our newsletter');
        expect(text).not.toContain('All rights reserved');
        expect(text).not.toMatch(/\bSport\b/);
    });

    test('gives lazy images their real address, and makes links absolute', async () => {
        const body = `${PARAGRAPHS}<figure><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-src="/images/photo.jpg" alt="The scene" width="800" height="600"></figure><p>See <a href="/2026/12/earlier">the earlier story</a> for the background to all of this.</p>`;
        const article = (await extractArticle(page(body), PAGE_URL, '')) ?? '';

        expect(article).toContain('src="https://news.example/images/photo.jpg"');
        expect(article).not.toContain('data:image');
        expect(article).toContain('href="https://news.example/2026/12/earlier"');
    });

    test('drops frames from hosts we do not embed, and keeps a video we do', async () => {
        const body = `${PARAGRAPHS}<iframe src="https://ads.example/slot" width="300" height="250"></iframe><iframe src="https://www.youtube.com/embed/abc123" width="560" height="315"></iframe>`;
        const article = (await extractArticle(page(body), PAGE_URL, '')) ?? '';

        expect(article).not.toContain('ads.example');
        expect(article).toContain('youtube.com/embed/abc123');
    });

    test('never keeps scripts, styles or event handlers', async () => {
        const body = `${PARAGRAPHS}<script>alert(1)</script><p onclick="alert(2)" style="color:red">One more paragraph that is long enough to stay part of the story itself.</p>`;
        const article = (await extractArticle(page(body), PAGE_URL, '')) ?? '';

        expect(article).not.toMatch(/<script|onclick|style=|alert/);
    });

    test('a page with almost no text (a JavaScript shell, a cookie wall) gives no article', async () => {
        expect(await extractArticle(page('<p>Please enable JavaScript to read this.</p>'), PAGE_URL, '')).toBeNull();
    });

    test('an article no longer than the feed\'s preview (a paywall teaser) gives no article', async () => {
        const preview = htmlToText(PARAGRAPHS);

        expect(await extractArticle(page(PARAGRAPHS), PAGE_URL, preview)).toBeNull();
    });

    test('scripts and styles do not count toward the size cap, and an unclosed one cuts the rest', async () => {
        const heavy = `<script>${'var x = 1;'.repeat(PARSE_MAX_CHARS / 5)}</script><style>${'a{}'.repeat(1000)}</style>`;

        expect(htmlToText(await extractArticle(page(PARAGRAPHS, heavy), PAGE_URL, ''))).toContain('Paragraph 8');
        expect(htmlToText(await extractArticle(page(`${PARAGRAPHS}<script>never closed ${'<p>'.repeat(5)}`), PAGE_URL, ''))).toContain('Paragraph 8');
    });

    test('a page whose text alone is past the cap is not parsed', async () => {
        const huge = `${PARAGRAPHS}${'<p>More and more text that never seems to end.</p>'.repeat(PARSE_MAX_CHARS / 40)}`;

        expect(await extractArticle(page(huge), PAGE_URL, '')).toBeNull();
    });

    test('a page that is not HTML at all gives no article', async () => {
        expect(await extractArticle('%PDF-1.7 binary junk', PAGE_URL, '')).toBeNull();
    });

    describe('a discussion page (Hacker News)', () => {
        const DISCUSSION_URL = 'https://news.ycombinator.com/item?id=1';
        const POST = 'I have written software for ten years, and lately an assistant writes most of my code for me. '.repeat(3);
        const discussion = (body: string) => `<!doctype html><html><head><title>Ask HN: How do I stay sharp? | Hacker News</title></head><body>
            <table class="fatitem">
                <tr class="athing" id="1"><td><span class="titleline"><a href="item?id=1">Ask HN: How do I stay sharp?</a></span></td></tr>
                <tr><td><a href="user?id=asker">asker</a> <span class="age" title="2026-12-18T10:00:00">1 hour ago</span></td></tr>
                ${body}
            </table>
            <table class="comment-tree"><tr class="athing comtr" id="2"><td><table><tr>
                <td class="ind"><img width="0"></td>
                <td><a href="user?id=replier">replier</a> <span class="age" title="2026-12-18T11:00:00">now</span>
                <div class="comment"><div class="commtext">A reply that belongs to the discussion, not the post.</div></div></td>
            </tr></table></td></tr></table>
        </body></html>`;

        test('gives the post without its replies', async () => {
            const text = htmlToText(await extractArticle(discussion(`<tr><td><div class="toptext">${POST}</div></td></tr>`), DISCUSSION_URL, ''));

            expect(text).toContain('I have written software for ten years');
            expect(text).not.toContain('A reply that belongs');
        });

        test('with no text of its own (a bare "Ask HN") gives no article', async () => {
            expect(await extractArticle(discussion(''), DISCUSSION_URL, '')).toBeNull();
        });
    });
});
