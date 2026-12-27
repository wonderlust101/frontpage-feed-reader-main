// Row 6's scene: the address is typed, then looked for, then found.

import { describe, expect, test } from 'bun:test';
import { ADDRESS, addFeedFrame } from '../../../../../src/app/(marketing)/_components/pictures/add-feed-picture';

const typed = ADDRESS.length + 1;

describe('addFeedFrame', () => {
    test('types the address a letter at a time', () => {
        expect([0, 1, 2, 5, typed].map((step) => addFeedFrame(step))).toEqual([
            { address: '', status: 'idle', isFound: false },
            { address: '', status: 'idle', isFound: false },
            { address: 's', status: 'idle', isFound: false },
            { address: 'sund', status: 'idle', isFound: false },
            { address: 'sundayskillet.blog', status: 'idle', isFound: false },
        ]);
    });

    test('then looks for the feed, then finds it', () => {
        expect(addFeedFrame(typed + 1)).toEqual({ address: ADDRESS, status: 'searching', isFound: false });
        expect(addFeedFrame(typed + 2)).toEqual({ address: ADDRESS, status: 'idle', isFound: true });
    });

    test('is the still picture at rest', () => {
        expect(addFeedFrame(null)).toEqual({ address: ADDRESS, status: 'idle', isFound: true });
    });
});
