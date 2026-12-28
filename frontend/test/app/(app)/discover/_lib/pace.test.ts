import { describe, expect, test } from 'bun:test';
import { paceOf } from '../../../../../src/app/(app)/discover/_lib/pace';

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
});
