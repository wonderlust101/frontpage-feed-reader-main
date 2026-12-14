// joinNames: names in a sentence, as toasts list what an action touched; shortName: a long title cut for a toast.

import { describe, expect, test } from 'bun:test';
import { joinNames, shortName } from '../../src/lib/join-names';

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

describe('shortName', () => {
    test('a long title is cut at a word break before 48 characters, ending in …', () => {
        const title = `${'Typographers in Switzerland shaped the signs '.repeat(3)}we read today`;
        const short = shortName(title);

        expect(title.length).toBeGreaterThan(140);
        expect(short).toBe('Typographers in Switzerland shaped the signs…');
        expect(short.length).toBeLessThanOrEqual(49);
    });

    test('a title up to 48 characters stays whole', () => {
        expect(shortName('Container queries in practice')).toBe('Container queries in practice');
        expect(shortName('x'.repeat(48))).toBe('x'.repeat(48));
    });

    test('one long word is cut at the limit', () => {
        expect(shortName('x'.repeat(60))).toBe(`${'x'.repeat(48)}…`);
    });
});
