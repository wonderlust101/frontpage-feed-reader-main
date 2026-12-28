// A story in the words a card has room for: whole sentences, how long ago, and its own site when there is nothing to read.

import { describe, expect, test } from 'bun:test';
import { storySite, storySummary, storyTime } from '../../../src/features/discover/story';
import { NOW, story } from '../../helpers/discover';

describe('storySummary', () => {
    const summaryOf = (summary: string, title = 'A title') => storySummary({ title, summary });

    test('keeps whole sentences, up to about 170 letters', () => {
        const first = `${'Long words go here '.repeat(5).trim()}.`;
        const second = `${'More words go here '.repeat(5).trim()}.`;

        expect(summaryOf(`${first} ${second}`)).toBe(first);
        expect(summaryOf('One thing.  Then\nanother. ')).toBe('One thing. Then another.');
    });

    test('an initial or an abbreviation does not end a sentence', () => {
        expect(summaryOf('Written by J. Smith for the U.S. press.')).toBe('Written by J. Smith for the U.S. press.');
    });

    test('keeps a first sentence that is too long, and text without an end, for the page to cut', () => {
        const long = `${'word '.repeat(50).trim()}.`;

        expect(summaryOf(long)).toBe(long);
        expect(summaryOf('No full stop at the end')).toBe('No full stop at the end');
    });

    test.each(['', '   ', 'null', 'Comments', 'Read more'])('says nothing for %p', (summary) => {
        expect(summaryOf(summary)).toBeNull();
    });

    test('says nothing when it only repeats the title', () => {
        const title = 'The closest known star has a planet';

        expect(summaryOf(`${title}, we think`, title)).toBeNull();
        expect(summaryOf('The closest known star has …', title)).toBeNull();
    });

    test('keeps one that starts like the title and goes on in its own way', () => {
        const summary = 'Exceptionally mild weather could see records broken on Christmas Day.';

        expect(summaryOf(summary, 'Exceptionally mild weather could break Christmas records')).toBe(summary);
    });
});

describe('storyTime', () => {
    test.each([
        ['2026-12-27T11:59:50.000Z', '1 min ago', true],
        ['2026-12-27T11:48:00.000Z', '12 min ago', true],
        ['2026-12-26T21:00:00.000Z', '15 hr ago', false],
        ['2026-12-25T11:00:00.000Z', '2 d ago', false],
        ['2026-12-15T09:00:00.000Z', 'Dec 15', false],
        // A feed's clock runs ahead of ours.
        ['2026-12-27T12:05:00.000Z', '1 min ago', true],
    ])('%s reads %s', (sortAt, label, isJustIn) => {
        expect(storyTime(sortAt, NOW)).toEqual({ label, isJustIn });
    });
});

describe('storySite', () => {
    test('is the site of a story with nothing to read here', () => {
        expect(storySite(story('a', { isLinkOnly: true, url: 'https://www.example.com/x' }))).toEqual({ href: 'https://www.example.com/x', host: 'example.com' });
    });

    test('is null for a story that opens here, and for an address that is not a web address', () => {
        expect(storySite(story('a'))).toBeNull();
        expect(storySite(story('a', { isLinkOnly: true, url: 'javascript:alert(1)' }))).toBeNull();
        expect(storySite(story('a', { isLinkOnly: true, url: null }))).toBeNull();
    });
});
