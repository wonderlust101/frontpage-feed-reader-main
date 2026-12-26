// initialsOf: the letters on the account avatar and the Settings decal, never empty while there is an email.

import { describe, expect, test } from 'bun:test';
import { initialsOf } from '../../../src/features/auth/initials';

describe('initialsOf', () => {
    test('two words give two letters', () => {
        expect(initialsOf('Sergei Borja', 'a@b.co')).toBe('SB');
    });

    test('only the first two words count', () => {
        expect(initialsOf('Ana María López', 'a@b.co')).toBe('AM');
    });

    test('one word gives one letter', () => {
        expect(initialsOf('Madonna', 'a@b.co')).toBe('M');
    });

    test('extra spaces are ignored and letters are upper case', () => {
        expect(initialsOf('  ada   lovelace ', 'a@b.co')).toBe('AL');
    });

    test('an emoji stays whole, flags and joined ones too', () => {
        expect(initialsOf('😀 Ada', 'a@b.co')).toBe('😀A');
        expect(initialsOf('🇵🇭 Ada', 'a@b.co')).toBe('🇵🇭A');
        expect(initialsOf('👩‍💻 Ada', 'a@b.co')).toBe('👩‍💻A');
    });

    test.each([
        ['(Ada) "L"', 'AL'],
        ['- Ada -', 'A'],
        ['2Pac Shakur', '2S'],
        ['李 小龙', '李小'],
        ['"" ()', 'Z'],
    ])('%s gives %s: punctuation is not an initial', (name, initials) => {
        expect(initialsOf(name, 'zoe@x.io')).toBe(initials);
    });

    test('an empty name falls back to the email', () => {
        expect(initialsOf('', 'zoe@x.io')).toBe('Z');
    });

    test('a blank name falls back to the email', () => {
        expect(initialsOf('   ', 'zoe@x.io')).toBe('Z');
    });
});
