// The tour's rules: doing and pressing Next, missing controls, leaving and coming back, the question after each page, and
// what each way out leaves on the account.

import { describe, expect, test } from 'bun:test';
import { currentStep, seenAfter, stepsLeft, tourReducer, type TourEvent, type TourState } from '../../../src/features/hints/tour-state';
import type { NextStop, TourPage, TourStop } from '../../../src/features/hints/tour-steps';

const COMPUTER = ['story-dot', 'category-menu', 'search'];
const PHONE = ['story-dot', 'menu-button', 'search'];
const ARTICLE = ['reading-settings', 'article-menu', 'search'];
// The tick boxes and the black bar only show once Select is pressed.
const SUBSCRIPTIONS = ['select-feeds', 'search'];

const STOPS: NextStop[] = ['article', 'discover', 'subscriptions'];

const IDLE: TourState = { kind: 'idle' };
const STOPPED: TourState = { kind: 'stopped' };
const GOODBYE: TourState = { kind: 'goodbye', page: 'subscriptions', changed: false };

const running = (page: TourStop, step: number): TourState => ({ kind: 'running', page, step });
const paused = (page: TourPage, step: number): TourState => ({ kind: 'paused', page, step });
const asking = (next: NextStop): TourState => ({ kind: 'asking', next });

const next = (controls: string[], more: { stops?: NextStop[]; changed?: boolean } = {}): TourEvent => ({ type: 'next', controls, stops: STOPS, changed: false, ...more });
const leave = (page: TourStop | null, hasOpenedStory = false): TourEvent => ({ type: 'leave', page, hasOpenedStory });

const after = (state: TourState, ...events: TourEvent[]) => events.reduce(tourReducer, state);

describe('the steps on the page', () => {
    const titles = (controls: string[], page: TourStop = 'front-page') => stepsLeft(page, 0, controls).map(({ step }) => step.title);

    test('a step whose control is missing is left out, so the offer counts what is there', () => {
        expect(stepsLeft('front-page', 0, COMPUTER)).toHaveLength(3);
        expect(titles(['story-dot', 'search'])).toEqual(['This Dot Means New', 'Jump Anywhere']);
        expect(titles([])).toEqual([]);
    });

    test('a phone gets its own category step, also while the menu with the categories is open', () => {
        expect(titles(PHONE)).toEqual(['This Dot Means New', 'Find Your Categories', 'Jump Anywhere']);
        expect(titles([...PHONE, 'category-menu'])).toEqual(['This Dot Means New', 'Find Your Categories', 'Jump Anywhere']);
    });

    test('steps that need Select count as there when Select is', () => {
        expect(titles(SUBSCRIPTIONS, 'subscriptions')).toHaveLength(3);
        expect(titles(['search'], 'subscriptions')).toEqual([]);
        expect(titles(['selection-bar'], 'subscriptions')).toEqual(['Choose What Happens']);
    });

    test('says which step of how many it is', () => {
        const place = (step: number, controls: string[]) => {
            const shown = currentStep('front-page', step, controls);

            return shown && `${shown.number} of ${shown.total}: ${shown.step.title}`;
        };

        expect(place(0, COMPUTER)).toBe('1 of 3: This Dot Means New');
        expect(place(1, PHONE)).toBe('2 of 3: Find Your Categories');
        expect(place(0, ['category-menu', 'search'])).toBe('1 of 2: Tidy Your Categories');
        expect(place(1, ['story-dot', 'search'])).toBe('2 of 2: Jump Anywhere');
        expect(place(0, [])).toBeNull();
    });

    test('only the last button on Subscriptions says Finish', () => {
        const buttons = (page: TourStop, controls: string[]) => stepsLeft(page, 0, controls).map(({ button }) => button);

        expect(buttons('front-page', COMPUTER)).toEqual(['Next', 'Next', 'Next']);
        expect(buttons('subscriptions', SUBSCRIPTIONS)).toEqual(['Next', 'Next', 'Finish']);
    });
});

describe('starting', () => {
    test('Show Me Around starts at the first step', () => {
        expect(after(IDLE, { type: 'start', page: 'article' })).toEqual(running('article', 0));
    });

    test('Take the Tour starts at the front page, whatever was going on', () => {
        for (const state of [IDLE, running('article', 1), paused('front-page', 2), asking('discover'), STOPPED, GOODBYE])
            expect(after(state, { type: 'start', page: 'front-page' })).toEqual(running('front-page', 0));
    });

    test('leaving the page it was started from is not leaving the tour', () => {
        expect(after(IDLE, { type: 'start', page: 'front-page' }, leave('article'))).toEqual(running('front-page', 0));
        expect(after(asking('article'), { type: 'goOn' }, leave('front-page', true))).toEqual(running('article', 0));
    });

    test('No Thanks leaves no tour behind', () => {
        expect(after(IDLE, { type: 'decline', page: 'front-page' })).toEqual(IDLE);
    });
});

describe('doing a step, or pressing Next', () => {
    test('goes on to the following step', () => {
        expect(after(running('front-page', 0), next(COMPUTER))).toEqual(running('front-page', 1));
        expect(after(running('front-page', 0), next(COMPUTER), next(COMPUTER))).toEqual(running('front-page', 2));
    });

    test('skips a step whose control is missing', () => {
        expect(after(running('front-page', 0), next(['story-dot', 'search']))).toEqual(running('front-page', 2));
    });

    test('starts from the step that shows, when the first ones are missing', () => {
        expect(after(running('front-page', 0), next(['category-menu', 'search']))).toEqual(running('front-page', 2));
    });

    test('the step that shows is the one it is at, so one before it that turns up later doesn’t come back', () => {
        const state = after(running('front-page', 0), { type: 'shown', step: 1 });

        expect(state).toEqual(running('front-page', 1));
        expect(after(state, leave('front-page'))).toEqual(paused('front-page', 1));
        expect(after(IDLE, { type: 'shown', step: 1 })).toEqual(IDLE);
    });

    test('after the last step there is, asks about the next page', () => {
        expect(after(running('front-page', 2), next(COMPUTER))).toEqual(asking('article'));
        expect(after(running('front-page', 0), next(['story-dot']))).toEqual(asking('article'));
    });

    test('does nothing once the page asks, so one press too many answers nothing', () => {
        for (const state of [IDLE, paused('front-page', 1), asking('article'), STOPPED, GOODBYE])
            expect(after(state, next(COMPUTER))).toEqual(state);
    });
});

describe('from page to page', () => {
    test('the whole tour: four pages, each asked about, then the goodbye', () => {
        const state = after(
            running('front-page', 2),
            next(COMPUTER), { type: 'goOn' }, leave('front-page', true),
            next(ARTICLE), next(ARTICLE), { type: 'goOn' }, leave('article'),
            next(['follow']),
        );

        expect(state).toEqual(asking('subscriptions'));
        expect(after(state, { type: 'goOn' }, leave('discover'), next(SUBSCRIPTIONS), next(SUBSCRIPTIONS), next(SUBSCRIPTIONS))).toEqual(GOODBYE);
    });

    test('ends after the article while the other stops do not exist', () => {
        expect(after(running('front-page', 2), next(COMPUTER, { stops: ['article'] }))).toEqual(asking('article'));
        expect(after(running('article', 1), next(ARTICLE, { stops: ['article'] }))).toEqual({ kind: 'goodbye', page: 'article', changed: false });
    });

    test('a stop left out is passed over, and the tour never turns back', () => {
        const stops: NextStop[] = ['subscriptions', 'discover'];

        expect(after(running('front-page', 2), next(COMPUTER, { stops }))).toEqual(asking('discover'));
        expect(after(running('article', 1), next(ARTICLE, { stops }))).toEqual(asking('discover'));
        expect(after(running('discover', 0), next(['follow'], { stops: ['article', 'subscriptions'] }))).toEqual(asking('subscriptions'));
        expect(after(running('subscriptions', 2), next(SUBSCRIPTIONS, { stops: ['article', 'discover'] }))).toEqual(GOODBYE);
    });

    test('a page with none of its controls is passed over, so the tour never waits out of sight', () => {
        expect(after(running('front-page', 0), next([]))).toEqual(asking('article'));
        expect(after(running('article', 0), next(COMPUTER))).toEqual(asking('discover'));
        expect(after(running('subscriptions', 0), next(['search']))).toEqual(GOODBYE);
    });

    test('the goodbye knows whether feeds were moved', () => {
        expect(after(running('subscriptions', 2), next(SUBSCRIPTIONS, { changed: true }))).toEqual({ kind: 'goodbye', page: 'subscriptions', changed: true });
    });

    test('Show Me answers only a question', () => {
        expect(after(paused('article', 1), { type: 'goOn' })).toEqual(paused('article', 1));
    });

    test('That’s Enough says where the tour is, and closing that ends it', () => {
        expect(after(asking('discover'), { type: 'end' })).toEqual(STOPPED);
        expect(after(asking('discover'), { type: 'end' }, { type: 'end' })).toEqual(IDLE);
        expect(after(GOODBYE, { type: 'end' })).toEqual(IDLE);
    });
});

describe('leaving and coming back', () => {
    test('opening the story is doing step 1: the tour waits at step 2', () => {
        expect(after(running('front-page', 0), leave('front-page', true))).toEqual(paused('front-page', 1));
        expect(after(running('front-page', 0), leave('front-page', true), { type: 'resume' })).toEqual(running('front-page', 1));
    });

    test('going anywhere else at step 1 waits at step 1', () => {
        expect(after(running('front-page', 0), leave('front-page'))).toEqual(paused('front-page', 0));
    });

    test('at any other step it waits at that step, also when a story is opened', () => {
        for (const hasOpenedStory of [true, false])
            expect(after(running('front-page', 2), leave('front-page', hasOpenedStory), { type: 'resume' })).toEqual(running('front-page', 2));
    });

    test('an article left halfway waits at its step, and going on to another story does none of them', () => {
        expect(after(running('article', 1), leave('article'))).toEqual(paused('article', 1));
        expect(after(running('article', 0), leave('article', true))).toEqual(paused('article', 0));
    });

    test('Subscriptions waits at its first step, as its ticks are gone by then', () => {
        expect(after(running('subscriptions', 2), leave('subscriptions'))).toEqual(paused('subscriptions', 0));
    });

    test('leaving Discover ends it: its tip shows there another time', () => {
        expect(after(running('discover', 0), leave('discover'))).toEqual(IDLE);
    });

    test('a question or a goodbye does not follow the reader to another page', () => {
        for (const state of [asking('article'), STOPPED, GOODBYE])
            expect(after(state, leave('front-page', true))).toEqual(IDLE);
    });

    test('nor from a page the tour has nothing on, while a tour on its way goes on', () => {
        expect(after(asking('article'), leave(null))).toEqual(IDLE);

        for (const state of [running('front-page', 0), paused('article', 1)])
            expect(after(state, leave(null))).toEqual(state);
    });

    test('a waiting tour, or none, stays as it is', () => {
        for (const state of [IDLE, paused('front-page', 1)])
            expect(after(state, leave('front-page', true))).toEqual(state);
    });

    test('Resume without a waiting tour does nothing', () => {
        expect(after(IDLE, { type: 'resume' })).toEqual(IDLE);
    });
});

describe('what the account remembers', () => {
    test('No Thanks marks the tour that was offered', () => {
        expect(seenAfter(IDLE, { type: 'decline', page: 'article' })).toBe('tour-article');
    });

    test('End Tour and Escape mark the tour they end, halfway or waiting', () => {
        expect(after(running('front-page', 0), { type: 'end' })).toEqual(IDLE);
        expect(seenAfter(running('front-page', 0), { type: 'end' })).toBe('tour-front-page');
        expect(seenAfter(paused('article', 1), { type: 'end' })).toBe('tour-article');
    });

    test('End Tour on the Discover step marks its tip', () => {
        expect(after(running('discover', 0), { type: 'end' })).toEqual(IDLE);
        expect(seenAfter(running('discover', 0), { type: 'end' })).toBe('tip-discover');
    });

    test("a page's last step marks it, whatever the answer to the question after it", () => {
        expect(seenAfter(running('front-page', 2), next(COMPUTER))).toBe('tour-front-page');
        expect(seenAfter(running('discover', 0), next(['follow']))).toBe('tip-discover');
        expect(seenAfter(running('subscriptions', 2), next(SUBSCRIPTIONS))).toBe('tour-subscriptions');
        expect(seenAfter(asking('article'), { type: 'end' })).toBeNull();
    });

    test('nothing is marked while the tour can still go on', () => {
        expect(seenAfter(running('front-page', 0), next(COMPUTER))).toBeNull();
        expect(seenAfter(running('front-page', 0), leave('front-page', true))).toBeNull();
        expect(seenAfter(running('discover', 0), leave('discover'))).toBeNull();
        expect(seenAfter(paused('front-page', 1), { type: 'resume' })).toBeNull();
        expect(seenAfter(IDLE, { type: 'start', page: 'front-page' })).toBeNull();
    });

    test('a page the reader never saw a step of is not marked', () => {
        expect(seenAfter(running('front-page', 0), next([]))).toBeNull();
        expect(seenAfter(running('article', 0), next(COMPUTER))).toBeNull();
        expect(seenAfter(running('subscriptions', 0), next(['search']))).toBeNull();
    });

    test('doing the step of a tour that waits marks nothing: it is still to be finished', () => {
        expect(seenAfter(paused('front-page', 2), next(COMPUTER))).toBeNull();
        expect(seenAfter(paused('article', 1), next(ARTICLE))).toBeNull();
    });

    test('closing what the bubble says afterwards marks nothing, nor does a Next that comes too late', () => {
        for (const state of [STOPPED, GOODBYE]) {
            expect(seenAfter(state, { type: 'end' })).toBeNull();
            expect(seenAfter(state, next(COMPUTER))).toBeNull();
        }

        expect(seenAfter(IDLE, next(COMPUTER))).toBeNull();
        expect(seenAfter(asking('article'), next(COMPUTER))).toBeNull();
    });
});
