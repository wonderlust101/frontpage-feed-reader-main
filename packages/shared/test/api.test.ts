// The readable-name rule both sides apply to category names and feed titles.

import { describe, expect, test } from 'bun:test';
import { isReadableName } from '../src/api';

describe('isReadableName', () => {
    test.each([
        ['letters', 'Design'],
        ['words with spaces', 'Front end'],
        ['a number', '2026'],
        ['punctuation only', '…'],
        ['an emoji built with a zero-width joiner', 'Dev 🧑‍💻'],
        ['an emoji alone', '🧑‍💻'],
        ['letters with a right-to-left mark', 'a‏b'],
    ])('accepts %s', (_case, text) => {
        expect(isReadableName(text)).toBe(true);
    });

    test.each([
        ['an empty string', ''],
        ['spaces only', '   '],
        ['control characters only', '\u0007\u0007'],
        ['a NUL inside letters', 'a\u0000b'],
        ['a tab inside letters', 'a\tb'],
        ['a newline inside letters', 'a\nb'],
        ['a C1 control inside letters (U+0085)', 'a\u0085b'],
        ['DEL inside letters', 'a\u007Fb'],
        ['zero-width spaces only', '​​'],
        ['a left-to-right mark only', '‎'],
    ])('refuses %s', (_case, text) => {
        expect(isReadableName(text)).toBe(false);
    });
});
