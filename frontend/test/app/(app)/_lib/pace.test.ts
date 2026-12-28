import { describe, expect, test } from 'bun:test';
import { paceOf } from '../../../../src/app/(app)/_lib/pace';

describe('paceOf', () => {
    test.each([
        [2815, 'About 402 articles a day'],
        [20, 'About 3 articles a day'],
        [7, 'About 1 article a day'],
        [6, 'About 6 articles a week'],
        [1, 'About 1 article a week'],
        [0, 'Now and then'],
    ])('%i articles in 7 days: %s', (lastWeek, words) => {
        expect(paceOf(lastWeek)).toBe(words);
    });

    test('in a row with little room, without the word articles', () => {
        expect([20, 3, 0].map((lastWeek) => paceOf(lastWeek, { isShort: true }))).toEqual(['About 3 a day', 'About 3 a week', 'Now and then']);
    });
});
