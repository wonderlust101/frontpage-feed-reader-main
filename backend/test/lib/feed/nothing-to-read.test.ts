import { describe, expect, test } from 'bun:test';
import { hasNothingToRead } from '../../../src/lib/feed/nothing-to-read';

describe('hasNothingToRead', () => {
    test.each([
        ['nothing', ''],
        ["Sportsnet's empty video box", '<div id="video_container-964016"></div>'],
        ['a link with no text', '<a href="/x"></a>'],
        ['only line breaks and spaces', '<p><br>&nbsp;</p>'],
        ['an uppercase link', '<A HREF="https://news.ycombinator.com/item?id=1">Comments</A>'],
        ['exactly two links', '<a href="https://e.x/a">Article</a> <a href="https://e.x/c">Comments</a>'],
        [
            'hnrss.org labels with a long article address',
            `<p>Article URL: <a href="https://e.x/${'a'.repeat(280)}">https://e.x/${'a'.repeat(280)}</a></p><p>Comments URL: <a href="https://news.ycombinator.com/item?id=1">https://news.ycombinator.com/item?id=1</a></p>`,
        ],
        ['a lone "Comments" link (Hacker News)', '<a href="https://news.ycombinator.com/item?id=1">Comments</a>'],
        [
            "hnrss.org's labels and counts",
            '<p>Article URL: <a href="https://e.x/a">https://e.x/a</a></p><p>Comments URL: <a href="https://e.x/c">https://e.x/c</a></p><p>Points: 12</p><p># Comments: 3</p>',
        ],
    ])('%s: nothing to read', (_name, html) => {
        expect(hasNothingToRead(html)).toBe(true);
    });

    test.each([
        ['a picture', '<p><img src="https://e.x/heron.jpg" alt="A heron"></p>'],
        ['a <picture>', '<picture><img src="https://e.x/a.jpg" alt=""></picture>'],
        ['a video', '<video src="https://e.x/a.mp4"></video>'],
        ['an audio player', '<audio src="https://e.x/a.mp3"></audio>'],
        ['an embed', '<iframe src="https://www.youtube-nocookie.com/embed/x"></iframe>'],
        ["the reader's card for a player it can't play", '<a href="https://e.x/a.mp3" data-media="audio"><strong>Audio on e.x</strong></a>'],
        ['one sentence', '<p>One real sentence.</p>'],
        ['a preview that stops mid-thought', '<p>The council voted on Tuesday to…</p>'],
        ['text around a link', '<p>Read the story <a href="https://e.x/a">here</a>.</p>'],
        ['a caption with its picture gone', '<figure><figcaption>The mayor at the opening on Tuesday.</figcaption></figure>'],
        [
            'a whole summary wrapped in one link',
            `<a href="https://e.x/a"><p>${'The council voted on Tuesday to close three libraries, citing a shortfall in the budget. '.repeat(4)}</p></a>`,
        ],
        ['a summary inside a link that starts with an address', `<a href="https://e.x/a">https://e.x/a ${'The council voted on Tuesday to close three libraries. '.repeat(6)}</a>`],
        ['a list of three links (a roundup)', '<a href="/1">One</a> <a href="/2">Two</a> <a href="/3">Three</a>'],
    ])('%s: something to read', (_name, html) => {
        expect(hasNothingToRead(html)).toBe(false);
    });
});
