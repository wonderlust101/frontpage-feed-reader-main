import { describe, expect, jest, test } from 'bun:test';
import { prepareArticle, prepareHere } from '../../../src/modules/images/images.article';

const LONG = 60_000;

// An article of these parts, longer than the ones prepared in the server's own process.
function longArticle(part: string): string {
    return part.repeat(Math.ceil(LONG / part.length));
}

const OPTIONS = {
    articleUrl: 'https://site.example/post',
    repeatedBlocks: new Set(['Follow us']),
    author: 'Ada',
    imageAlts: {},
    imageSizes: new Map([['https://cdn.example/a.png', { width: 640, height: 480 }]]),
};

describe('prepareArticle', () => {
    test.each([
        ['a short article', '<p>Words.</p><img src="https://cdn.example/a.png">'],
        ['a long one', longArticle('<h3>Part</h3><p>Words of a story.</p><img src="https://cdn.example/a.png"><p>Follow us</p>')],
    ])('%s comes out the same as in the server\'s own process, picture links and sizes included', async (_length, html) => {
        const prepared = await prepareArticle(html, OPTIONS);

        expect(prepared).toEqual(prepareHere(html, OPTIONS));
        expect(prepared.html).toContain('width="640"');
        expect(prepared.html).toContain('/api/images/full?url=https%3A%2F%2Fcdn.example%2Fa.png&amp;sig=');
        expect(prepared.isLinkOnly).toBe(false);
    });

    test('says when nothing is left to read', async () => {
        expect((await prepareArticle('', OPTIONS)).isLinkOnly).toBe(true);
    });

    test('this process goes on answering while a long article is prepared', async () => {
        let ticks = 0;
        const clock = setInterval(() => ticks++, 5);

        await prepareArticle('<p>a</p>a<b>b</b>'.repeat(20_000), OPTIONS);
        clearInterval(clock);

        expect(ticks).toBeGreaterThan(10);
    });

    test('one that takes too long opens without its text', async () => {
        jest.useFakeTimers();

        try {
            const preparing = prepareArticle('<p>a</p>a<b>b</b>'.repeat(20_000), OPTIONS);

            // Its turn has come, and its time runs.
            for (let turn = 0; turn < 5; turn++)
                await Promise.resolve();

            jest.advanceTimersByTime(4_000);

            expect(await preparing).toEqual({ html: '', readingMinutes: 1, isLinkOnly: true });
        } finally {
            jest.useRealTimers();
        }
    });
});
