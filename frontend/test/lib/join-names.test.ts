// joinNames: names in a sentence, as toasts list what an action touched.

import { describe, expect, test } from 'bun:test';
import { joinNames } from '../../src/lib/join-names';

describe('joinNames', () => {
    test.each([
        [[], ''],
        [['Design'], 'Design'],
        [['Design', 'Music'], 'Design and Music'],
        [['Design', 'Music', 'Trips'], 'Design, Music and Trips'],
    ])('joins %p as %p', (names, joined) => {
        expect(joinNames(names)).toBe(joined);
    });
});
