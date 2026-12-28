'use client';

// The tour as the note, the guide and the account menu use it: where it is, and what the reader does with it. The rules
// (tour-state.ts) say what comes of that; what is over is saved to the account.

import type { Hint } from '@frontpage/shared';
import type { Route } from 'next';
import { seenAfter, tourReducer, type TourEvent } from '@/features/hints/tour-state';
import { HINT_OF, type NextStop, type TourPage, type TourStop } from '@/features/hints/tour-steps';
import { useSeen } from '@/features/preferences/hooks/use-seen';
import { firstStory } from '../_lib/tour-pages';
import { useTourState, useTourStore } from '../_lib/tour-store';

// The pages the tour goes on to after the front page. Discover and Subscriptions join once their steps are drawn.
const STOPS: readonly NextStop[] = ['article'];

const ALL_PAGES: readonly TourStop[] = ['front-page', ...STOPS];

export function useTour() {
    const store = useTourStore();
    const { tour, done, isWhole, finished, story, ended } = useTourState((state) => state);
    const { has, mark } = useSeen();

    // From the store, not the last render: two events can follow each other at once.
    function send(event: TourEvent) {
        const before = store.getState();
        const hint = seenAfter(before.tour, event);
        const over = hint ? [hint] : [];

        store.setState({ tour: tourReducer(before.tour, event), done: null, finished: [...before.finished, ...over], ended: [...before.ended, ...over] });

        // Not saved, it is still over for this visit.
        if (hint)
            void mark(hint);
    }

    function isSeen(hint: Hint): boolean {
        return ended.includes(hint) || has(hint);
    }

    // On from a step, or past a page with none: `controls` as they were before it was done.
    function next(controls: readonly string[]) {
        const now = store.getState();
        const isWanted = (stop: NextStop) => now.isWhole || !isSeen(HINT_OF[stop]);
        const canReach = (stop: NextStop) => stop !== 'article' || now.story !== null || firstStory() !== null;

        send({ type: 'next', controls, stops: STOPS.filter((stop) => isWanted(stop) && canReach(stop)), changed: false });
    }

    return {
        tour,
        done,
        story,
        isSeen,
        send,
        next,
        // The control's menu opened (null), or closed again: `controls` as they were before.
        setDone: (controls: readonly string[] | null) => store.setState({ done: controls, story: (firstStory()?.getAttribute('href') ?? null) as Route | null }),
        // A page's own tour, from its offer.
        start: (page: TourPage) => {
            store.setState({ isWhole: false });
            send({ type: 'start', page });
        },
        takeTour: () => {
            store.setState({ isWhole: true, finished: [] });
            send({ type: 'start', page: 'front-page' });
        },
        leave: (page: TourPage | null, hasOpenedStory: boolean) => {
            const pending = store.getState().done;

            // Done, but still saying so: the reader isn't asked to do it again.
            if (pending)
                next(pending);

            // Done with the page too (the search led away): what comes after it is said where the reader is now.
            if (!pending || store.getState().tour.kind === 'running')
                send({ type: 'leave', page, hasOpenedStory });
        },
        // The guide couldn't be loaded: no tour runs or is offered for this visit, and the account isn't told.
        giveUp: () => store.setState({ tour: { kind: 'idle' }, done: null, ended: ALL_PAGES.map((page) => HINT_OF[page]) }),
        // Each page of the tour, and whether it is done; not the ones passed over. `upTo`: the page about to be asked for,
        // none at the goodbye.
        pages: (upTo: TourStop | null) => {
            const ahead = upTo === null ? [] : ALL_PAGES.slice(ALL_PAGES.indexOf(upTo));

            return ALL_PAGES
                .map((page) => ({ page, isDone: isWhole ? finished.includes(HINT_OF[page]) : isSeen(HINT_OF[page]) }))
                .filter(({ page, isDone }) => isDone || ahead.includes(page));
        },
    };
}
