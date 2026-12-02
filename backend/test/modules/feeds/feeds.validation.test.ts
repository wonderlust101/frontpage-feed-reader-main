import { describe, expect, test } from 'bun:test';
import { parseInput } from '../../../src/lib/validation';
import { fetchQuery } from '../../../src/modules/feeds/feeds.validation';

describe('fetchQuery', () => {
    test('passes a single url through', () => {
        expect(parseInput(fetchQuery, { url: 'css-tricks.com/feed' })).toEqual({ url: 'css-tricks.com/feed' });
    });

    test('a missing or repeated url is undefined, for parseFeedUrl to answer invalid_url', () => {
        expect(parseInput(fetchQuery, {}).url).toBeUndefined();
        expect(parseInput(fetchQuery, { url: ['a', 'b'] }).url).toBeUndefined();
    });
});
