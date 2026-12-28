// Row 1's scene: loose feeds land in their categories, and the counts end where the still picture has them.

import { describe, expect, test } from 'bun:test';
import { LOOSE_FEEDS, unreadAt } from '../../../../../src/app/(marketing)/_components/pictures/category-picture';
import { SAMPLE_CATEGORY_ROWS } from '../../../../../src/app/(marketing)/_data/sample-front-page';

const inStill = (unread: ReturnType<typeof unreadAt>) => SAMPLE_CATEGORY_ROWS.every((row) => row.unread === unread[row.name]);

describe('unreadAt', () => {
    test('starts with nothing sorted', () => {
        expect(Object.values(unreadAt(0))).toEqual([0, 0, 0, 0]);
        expect(Object.values(unreadAt(1))).toEqual([0, 0, 0, 0]);
    });

    test('adds each feed as it lands, to its category and to All Items', () => {
        const [first] = LOOSE_FEEDS;

        expect(unreadAt(2)).toEqual({ ...unreadAt(0), 'Front Page': first!.unread, [first!.category]: first!.unread });
    });

    test('ends on the still picture’s counts, which is what null draws', () => {
        expect(inStill(unreadAt(LOOSE_FEEDS.length + 1))).toBe(true);
        expect(inStill(unreadAt(null))).toBe(true);
        expect(inStill(unreadAt(2))).toBe(false);
    });
});
