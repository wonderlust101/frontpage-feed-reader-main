// The add-feed dialog's steps: what the form keeps while it searches, what clears its answer, and the sentence each answer
// is read out with. How they look is covered through the dialog (add-feed-dialog.test.tsx).

import { describe, expect, test } from 'bun:test';
import { answerSentence, answerTo, EMPTY_FORM, searchingStep, slowStep, withoutAddressAnswer, withoutNameAnswer, type FormAnswer, type Step } from '../../../../src/app/(app)/_lib/add-feed-step';
import { subscription } from '../../../helpers/reader';

const FEED = { ...subscription('s-css', 'f-css', 'CSS-Tricks', 'design'), description: null };
const DESIGN = { name: 'Design', color: 'blue' };
const NO_FEED = { status: 422, code: 'not_a_feed', retryable: false } as const;

const ADDED: Step = { kind: 'added', subscription: FEED, foundOn: null, undoProblem: null, replaces: null };
const REFUSED: FormAnswer = { kind: 'refused', failure: NO_FEED, address: 'example.com', lead: '' };
const NAME_TAKEN: FormAnswer = { kind: 'name', message: 'You already have this category.' };

const form = (answer: FormAnswer | null, status: 'idle' | 'searching' | 'slow' = 'idle'): Step => ({ kind: 'form', status, answer });

describe('a search', () => {
    test('keeps the last refusal on screen until the next answer is in', () => {
        expect(searchingStep(form(REFUSED))).toEqual(form(REFUSED, 'searching'));
    });

    test('drops a refused name, which is about to be tried again', () => {
        expect(searchingStep(form(NAME_TAKEN))).toEqual(form(null, 'searching'));
    });

    test('that turns out slow drops the refusal too, whose place the slow-site line takes', () => {
        expect(slowStep(form(REFUSED, 'searching'))).toEqual(form(null, 'slow'));
    });

    test('that has ended is never slow', () => {
        const idle = form(REFUSED);

        expect(slowStep(idle)).toBe(idle);
        expect(slowStep(ADDED)).toBe(ADDED);
    });
});

describe('answerTo', () => {
    const asked = { address: 'css-tricks.com', lead: 'Created Music. ', feeds: [FEED], categoryOf: () => DESIGN };

    test('a feed already followed: that feed, and where it is filed', () => {
        expect(answerTo({ kind: 'already', subscriptionId: 's-css' }, asked)).toEqual({
            kind: 'already',
            feed: { feedId: 'f-css', slug: 'f-css', title: 'CSS-Tricks', categoryId: 'design' },
            category: DESIGN,
            lead: 'Created Music. ',
        });
    });

    test('one the reader’s list doesn’t have: no feed to open', () => {
        expect(answerTo({ kind: 'already', subscriptionId: 's-gone' }, asked)).toMatchObject({ kind: 'already', feed: null });
    });

    test('a refusal keeps the address it is about', () => {
        expect(answerTo({ kind: 'failed', failure: NO_FEED }, asked)).toEqual({ kind: 'refused', failure: NO_FEED, address: 'css-tricks.com', lead: 'Created Music. ' });
    });
});

describe('typing', () => {
    test.each<FormAnswer>([{ kind: 'no-address' }, REFUSED, { kind: 'already', feed: null, category: DESIGN, lead: '' }])('another address clears its answer (%o)', (answer) => {
        expect(withoutAddressAnswer(form(answer))).toBe(EMPTY_FORM);
    });

    test('another address leaves the name’s problem, and another name the address’s', () => {
        const [named, refused] = [form(NAME_TAKEN), form(REFUSED)];

        expect(withoutAddressAnswer(named)).toBe(named);
        expect(withoutNameAnswer(refused)).toBe(refused);
        expect(withoutNameAnswer(named)).toEqual(EMPTY_FORM);
    });

    test('changes nothing when there is no answer', () => {
        expect(withoutAddressAnswer(EMPTY_FORM)).toBe(EMPTY_FORM);
        expect(withoutNameAnswer(ADDED)).toBe(ADDED);
    });
});

describe('answerSentence', () => {
    test.each<[FormAnswer, string]>([
        [{ kind: 'no-address' }, 'Paste a site’s or feed’s address first.'],
        [NAME_TAKEN, 'You already have this category.'],
        [{ kind: 'already', feed: null, category: DESIGN, lead: 'Created Music. ' }, 'Created Music. You already follow this, filed under Design.'],
        [{ ...REFUSED, lead: 'Created Music. ' }, 'Created Music. example.com has no feed.'],
    ])('%o', (answer, sentence) => {
        expect(answerSentence(answer)).toBe(sentence);
    });
});
