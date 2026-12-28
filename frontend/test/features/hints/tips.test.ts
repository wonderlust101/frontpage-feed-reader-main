// The four small tips' words, with a mouse, under a finger and on a phone.

import { describe, expect, test } from 'bun:test';
import { tipFor, type TipPage } from '../../../src/features/hints/tips';
import { HINT_OF, MORE, TOUR_STEPS } from '../../../src/features/hints/tour-steps';

const say = (page: TipPage, pointer: 'mouse' | 'touch', isPhone = false) => {
    const { target, title, text } = tipFor(page, { name: 'Science', isPhone });

    return [target, title, text[pointer]];
};

describe('each tip has its row’s words', () => {
    test.each([
        ['discover', 'follow', 'Found Something Good?', 'Press Follow and its new articles show up on your front page.', 'Tap Follow and its new articles show up on your front page.'],
        ['category', 'page-layout', 'Give Science Its Own Look', 'Pick a layout here and only Science changes.', 'Pick a layout here and only Science changes.'],
        ['feed', 'page-menu', 'Not Quite Right?', `Press ${MORE} to move this feed, rename it or unsubscribe.`, `Tap ${MORE} to move this feed, rename it or unsubscribe.`],
        ['add-feed', 'add-address', 'Not on Discover?', 'Paste any site’s address and we’ll look for its feed.', 'Paste any site’s address and we’ll look for its feed.'],
    ] as const)('%s', (page, target, title, mouse, touch) => {
        expect(say(page, 'mouse')).toEqual([target, title, mouse]);
        expect(say(page, 'touch')).toEqual([target, title, touch]);
    });

    test('on a phone the layouts are in the page’s ⋯, so the category’s points there', () => {
        expect(say('category', 'touch', true)).toEqual(['page-menu', 'Give Science Its Own Look', `Tap ${MORE} to pick a layout just for Science.`]);
        expect(say('category', 'mouse', true)).toEqual(['page-menu', 'Give Science Its Own Look', `Press ${MORE} to pick a layout just for Science.`]);
    });
});

test('Discover’s is the whole tour’s step there', () => {
    expect(tipFor('discover', { name: '', isPhone: false })).toBe(TOUR_STEPS.discover[0]!);
});

test('one hint for every category, and one for every feed', () => {
    expect([HINT_OF.category, HINT_OF.feed]).toEqual(['tip-category', 'tip-feed']);
});
