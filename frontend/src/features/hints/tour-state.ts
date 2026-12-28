// The tour's rules: where it is, and what each thing the reader does makes of it. A step is its place in TOUR_STEPS, from 0;
// what shows is the first one from there on whose control is on the page.

import type { Hint } from '@frontpage/shared';
import { HINT_OF, TOUR_STEPS, type NextStop, type PageStep, type TourPage, type TourStep, type TourStop } from './tour-steps';

export type TourState =
    | { kind: 'idle' }
    // Also while the reader is on the way to `page`: until its controls are there, nothing shows.
    | { kind: 'running'; page: TourStop; step: number }
    // Left halfway: a note offers the rest, back on `page`.
    | { kind: 'paused'; page: TourPage; step: number }
    | { kind: 'asking'; next: NextStop }
    // After That's Enough: the bubble says where the tour is.
    | { kind: 'stopped' }
    | { kind: 'goodbye'; page: TourStop; changed: boolean };

// `controls` are always the `data-tour` names on the page right now.
export type TourEvent =
    // Show Me Around, or Take the Tour (the front page, from anywhere).
    | { type: 'start'; page: TourPage }
    // No Thanks.
    | { type: 'decline'; page: TourPage }
    // Next, or doing the step; also for a page that turns out to have none of its controls, which the tour then passes over.
    // `stops`: the pages after the front page the tour goes on to. `changed`: feeds were moved during the tour.
    | { type: 'next'; controls: readonly string[]; stops: readonly NextStop[]; changed: boolean }
    // The step on screen, when the ones before it have no control: it doesn't go back to them should one turn up.
    | { type: 'shown'; step: number }
    // Show Me.
    | { type: 'goOn' }
    // `page`: null for one the tour has nothing on.
    | { type: 'leave'; page: TourStop | null; hasOpenedStory: boolean }
    // Resume Tour.
    | { type: 'resume' }
    // End Tour, That's Enough, Close or Escape.
    | { type: 'end' };

export interface StepHere { index: number; step: TourStep; button: 'Next' | 'Finish' }

type EventOf<Type extends TourEvent['type']> = Extract<TourEvent, { type: Type }>;

// The way through the pages after the front page.
const ROUTE: readonly NextStop[] = ['article', 'discover', 'subscriptions'];

export function tourReducer(state: TourState, event: TourEvent): TourState {
    switch (event.type) {
        case 'start':
            return { kind: 'running', page: event.page, step: 0 };
        case 'decline':
            return state;
        case 'next':
            return state.kind === 'running' ? goToNext(state, event) : state;
        case 'shown':
            return state.kind === 'running' ? { ...state, step: event.step } : state;
        case 'goOn':
            return state.kind === 'asking' ? { kind: 'running', page: state.next, step: 0 } : state;
        case 'leave':
            return leave(state, event);
        case 'resume':
            return state.kind === 'paused' ? { ...state, kind: 'running' } : state;
        case 'end':
            return state.kind === 'asking' ? { kind: 'stopped' } : { kind: 'idle' };
        default:
            return event satisfies never;
    }
}

// What the account should remember because of `event`: a tour that was turned down, ended or finished isn't offered again.
export function seenAfter(state: TourState, event: TourEvent): Hint | null {
    switch (event.type) {
        case 'decline':
            return HINT_OF[event.page];
        case 'end':
            return state.kind === 'running' || state.kind === 'paused' ? HINT_OF[state.page] : null;
        case 'next':
            // Only from the last step there is. With none, the reader never saw this page's tour, so it can still be offered.
            return state.kind === 'running' && stepsLeft(state.page, state.step, event.controls).length === 1 ? HINT_OF[state.page] : null;
        default:
            return null;
    }
}

// The steps of `page` from the one at `from` on, without those whose control isn't there.
export function stepsLeft(page: TourStop, from: number, controls: readonly string[]): StepHere[] {
    return TOUR_STEPS[page].flatMap((step, index) => {
        const shown = index < from ? null : stepHere(step, controls);

        return shown ? [{ index, step: shown, button: step.button ?? 'Next' }] : [];
    });
}

// The step to show, as "2 of 3"; null while none of the controls it could point at is there.
export function currentStep(page: TourStop, from: number, controls: readonly string[]): (StepHere & { number: number; total: number }) | null {
    const left = stepsLeft(page, from, controls);
    const [current] = left;

    if (!current)
        return null;

    const total = stepsLeft(page, 0, controls).length;

    return { ...current, number: total - left.length + 1, total };
}

function goToNext({ page, step }: Extract<TourState, { kind: 'running' }>, { controls, stops, changed }: EventOf<'next'>): TourState {
    const [, following] = stepsLeft(page, step, controls);

    if (following)
        return { kind: 'running', page, step: following.index };

    // The front page isn't on the route (-1), so all of it comes after it.
    const ahead = ROUTE.slice(ROUTE.findIndex((stop) => stop === page) + 1);
    const next = ahead.find((stop) => stops.includes(stop));

    return next ? { kind: 'asking', next } : { kind: 'goodbye', page, changed };
}

function leave(state: TourState, { page, hasOpenedStory }: EventOf<'leave'>): TourState {
    if (state.kind === 'idle' || state.kind === 'paused')
        return state;

    if (state.kind !== 'running')
        return { kind: 'idle' };

    // Show Me and Take the Tour lead to another page: leaving this one is on the way there.
    if (state.page !== page)
        return state;

    switch (state.page) {
        case 'front-page':
            // Opening the story is the first step, done.
            return { kind: 'paused', page: state.page, step: hasOpenedStory && state.step === 0 ? 1 : state.step };
        case 'article':
            return { kind: 'paused', page: state.page, step: state.step };
        case 'subscriptions':
            // Its ticks are gone by the next visit.
            return { kind: 'paused', page: state.page, step: 0 };
        case 'discover':
            // Its tip shows on the next visit by itself.
            return { kind: 'idle' };
    }
}

function stepHere(step: PageStep, controls: readonly string[]): TourStep | null {
    if (step.phone && controls.includes(step.phone.target))
        return step.phone;

    const isHere = controls.includes(step.target) || (step.needs !== undefined && controls.includes(step.needs));

    return isHere ? step : null;
}
