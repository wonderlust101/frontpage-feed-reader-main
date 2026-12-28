// The tours' words: every row of FRR-67's table, the phone's own step, and the bubble's messages between and after pages.

import { Glob } from 'bun';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HINTS } from '@frontpage/shared';
import { tipFor } from '../../../src/features/hints/tips';
import { goodbyeMessage, HINT_OF, MORE, offerMessage, pagesSeenLabel, QUESTIONS, resumeMessage, SEARCH_KEY, stoppedMessage, TOUR_STEPS, type TourPage, type TourStop } from '../../../src/features/hints/tour-steps';

const STOPS = Object.keys(TOUR_STEPS) as TourStop[];

const ALL_STEPS = STOPS.flatMap((page) => TOUR_STEPS[page].flatMap((step) => (step.phone ? [step, step.phone] : [step])));

const SRC = join(import.meta.dir, '../../../src');

// The names the app's own controls carry: data-tour="search", or data-tour={isUnread ? 'story-dot' : undefined}.
function controlsInSource(): Set<string> {
    const files = [...new Glob('**/*.tsx').scanSync(SRC)].filter((file) => !file.startsWith('app/design-system/'));
    const attributes = files.flatMap((file) => [...readFileSync(join(SRC, file), 'utf8').matchAll(/data-tour=(?:"([^"]+)"|\{[^}]*?'([^']+)'[^}]*\})/g)]);

    return new Set(attributes.map(([, plain, conditional]) => plain ?? conditional ?? ''));
}

const titles = (page: TourStop) => TOUR_STEPS[page].map((step) => step.title);

describe('the steps', () => {
    test("each page has its row's steps, in order", () => {
        expect(titles('front-page')).toEqual(['This Dot Means New', 'Tidy Your Categories', 'Jump Anywhere']);
        expect(titles('article')).toEqual(['Make It Comfortable', 'More You Can Do']);
        expect(titles('subscriptions')).toEqual(['Change Several at Once', 'Pick a Few Feeds', 'Choose What Happens']);
    });

    test('each step points at its own control', () => {
        const targets = ALL_STEPS.map((step) => step.target);

        expect(new Set(targets).size).toBe(targets.length);
    });

    test('each control a step or a tip points at is in the app, so moving a button never breaks one quietly', () => {
        const drawn = controlsInSource();
        const tips = [false, true].flatMap((isPhone) => (['discover', 'category', 'feed', 'add-feed'] as const).map((page) => tipFor(page, { name: '', isPhone })));
        const targets = [...ALL_STEPS, ...tips].map((step) => step.target);

        expect(targets.filter((target) => !drawn.has(target))).toEqual([]);
        expect([...drawn].filter((name) => !targets.includes(name))).toEqual([]);
    });

    test('the first step says what opening the story does', () => {
        expect(TOUR_STEPS['front-page'][0]?.text.mouse).toBe('Open the story and the dot goes away.');
    });

    test('on a phone the category step is Find Your Categories, at the menu button', () => {
        expect(TOUR_STEPS['front-page'][1]?.phone).toEqual({
            target: 'menu-button',
            title: 'Find Your Categories',
            text: { mouse: 'Press here to see them all.', touch: 'Tap here to see them all.' },
        });
    });

    test("on Discover the step is that page's tip", () => {
        expect(TOUR_STEPS.discover).toEqual([{
            target: 'follow',
            title: 'Found Something Good?',
            text: {
                mouse: 'Press Follow and its new articles show up on your front page.',
                touch: 'Tap Follow and its new articles show up on your front page.',
            },
        }]);
    });

    test('Subscriptions teaches one job in three short lines', () => {
        expect(TOUR_STEPS.subscriptions.map((step) => step.text.mouse)).toEqual(['Press Select.', 'Tick the ones you want to change.', 'Move them to another category, for example.']);
        expect(TOUR_STEPS.subscriptions.map((step) => step.text.touch)).toEqual(['Tap Select.', 'Tick the ones you want to change.', 'Move them to another category, for example.']);
    });

    test('Tap on touch screens, Press otherwise', () => {
        expect(ALL_STEPS.filter((step) => /press/i.test(step.text.touch) || /\btap\b/i.test(step.text.mouse))).toEqual([]);
    });

    test('the dots and the search shortcut are marked for the bubble to draw, not written out', () => {
        expect(TOUR_STEPS['front-page'][1]?.text.mouse).toBe(`Press ${MORE} to rename one or change its color.`);
        expect(TOUR_STEPS.article[1]?.text.touch).toBe(`Tap ${MORE} to mark it unread or copy its link.`);
        expect(TOUR_STEPS['front-page'][2]?.text.mouse).toBe(`Press ${SEARCH_KEY} and type the name of a feed or category.`);
        expect(JSON.stringify(TOUR_STEPS)).not.toMatch(/⋯|Ctrl|—/);
    });
});

describe('the offers', () => {
    const offer = (page: TourPage, { steps = 3, pages = 4 } = {}) => {
        const { title, text } = offerMessage(page, { steps, pages });

        return `${title} ${text}`;
    };

    test('the front page’s says how many pages its tour goes on to', () => {
        expect(offer('front-page')).toBe('Your front page is ready. A short tour of 4 pages. Stop whenever you like.');
        expect(offer('front-page', { pages: 1 })).toBe('Your front page is ready. A short tour of this page. Stop whenever you like.');
    });

    test('an article’s says how many steps are really there, and Subscriptions’ what they are for', () => {
        expect(offer('article', { steps: 2 })).toBe('First article? See how to make reading comfortable in 2 quick steps.');
        expect(offer('article', { steps: 1 })).toBe('First article? See how to make reading comfortable in one quick step.');
        expect(offer('subscriptions')).toBe('Lots of feeds? See how to change several at once.');
    });

    test('the answers', () => {
        expect([offerMessage('front-page', { steps: 3, pages: 4 }), offerMessage('subscriptions', { steps: 3, pages: 1 })].map(({ yes, no }) => [yes, no])).toEqual([['Show Me Around', 'No Thanks'], ['Show Me How', 'No Thanks']]);
    });
});

describe('between and after pages', () => {
    test('asks about each next stop by name', () => {
        expect(QUESTIONS.article).toEqual({ title: 'Next: Reading an Article', text: '2 quick steps.', yes: 'Show Me', no: 'That’s Enough' });
        expect(QUESTIONS.discover.title).toBe('Next: Discover');
        expect(QUESTIONS.subscriptions).toEqual({ title: 'Last Stop: Subscriptions', text: '3 quick steps, and you’ve seen it all.', yes: 'Show Me', no: 'That’s Enough' });
    });

    test('a question promises as many steps as the page has', () => {
        expect(QUESTIONS.article.text).toStartWith(`${TOUR_STEPS.article.length} `);
        expect(QUESTIONS.subscriptions.text).toStartWith(`${TOUR_STEPS.subscriptions.length} `);
    });

    test('says which pages are done, for a screen reader', () => {
        expect(pagesSeenLabel(1, 4)).toBe('1 of 4 pages seen');
    });

    test('a paused tour says how many steps are left', () => {
        expect(resumeMessage(2)).toEqual({ title: 'Finish the tour?', text: '2 steps left.', yes: 'Resume Tour', no: 'End Tour' });
        expect(resumeMessage(1).text).toBe('Just one step left.');
    });

    test('the goodbye after Subscriptions says where the feeds are', () => {
        expect(goodbyeMessage('subscriptions', true).text).toBe('Your feeds are where you put them. Enjoy your front page.');
        expect(goodbyeMessage('subscriptions', false)).toEqual({
            title: 'That’s the Whole Tour!',
            text: 'Your feeds are just as you left them. Enjoy your front page.',
            yes: 'Go to My Front Page',
            no: 'Close',
        });
    });

    test('the goodbye anywhere else says nothing about feeds', () => {
        expect(goodbyeMessage('article', false).text).toBe('Enjoy your front page.');
    });

    test('stopping says where the tour is: the account menu, or the menu at the top left where the account is behind it', () => {
        expect(stoppedMessage(['search'])).toEqual({ title: 'No Problem!', text: 'If you change your mind, the tour is in your account menu.', no: 'Close' });
        expect(stoppedMessage(['menu-button', 'search']).text).toBe('If you change your mind, the tour is in the menu at the top left.');
    });
});

test('every hint but the welcome belongs to one page', () => {
    expect(Object.values(HINT_OF).sort()).toEqual(HINTS.filter((hint) => hint !== 'welcome').sort());
});
