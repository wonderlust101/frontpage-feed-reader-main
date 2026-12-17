import { describe, expect, test } from 'bun:test';
import { fingerprint, withoutRepeatedSentences } from '../../../src/lib/feed/repeats';

describe('fingerprint', () => {
    test('ignores case and spacing, and stays short', () => {
        expect(fingerprint('  Become a   Member\nToday. ')).toBe('become a member today.');
        expect(fingerprint('a'.repeat(1_000))).toHaveLength(300);
    });
});

describe('withoutRepeatedSentences', () => {
    const TAIL = 'Do stories like this matter to you? Become a Colossal Member today.';

    test('drops sentences most summaries share (a membership plea)', () => {
        const summaries = ['One sculpture.', 'Two paintings.', 'Three murals.', 'Four photos.', 'Five quilts.'].map((text) => `${text} ${TAIL}`);

        expect(withoutRepeatedSentences(summaries)).toEqual(['One sculpture.', 'Two paintings.', 'Three murals.', 'Four photos.', 'Five quilts.']);
    });

    test('drops a label most summaries start with', () => {
        const summaries = ['Sleep is learned.', 'Anger can help.', 'Grief takes time.', 'Habits stick.', 'Walking calms.'].map((text) => `Personal Perspective: ${text}`);

        expect(withoutRepeatedSentences(summaries)).toEqual(['Sleep is learned.', 'Anger can help.', 'Grief takes time.', 'Habits stick.', 'Walking calms.']);
    });

    test('keeps a sentence only a few summaries share', () => {
        const summaries = Array.from({ length: 10 }, (_, index) => `Story number ${index}.${index < 2 ? ' The vote passed.' : ''}`);

        expect(withoutRepeatedSentences(summaries)).toEqual(summaries);
    });

    test('a feed of two items is left alone', () => {
        const summaries = [`A. ${TAIL}`, `B. ${TAIL}`];

        expect(withoutRepeatedSentences(summaries)).toEqual(summaries);
    });

    test('a summary that was only the repeated sentence becomes empty', () => {
        expect(withoutRepeatedSentences([TAIL, `A. ${TAIL}`, `B. ${TAIL}`])).toEqual(['', 'A.', 'B.']);
    });
});
