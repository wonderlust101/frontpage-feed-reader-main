'use client';

// The tour as the note, the guide and the account menu use it: where it is, and what the reader does with it. The rules
// (tour-state.ts) say what comes of that; what is over is saved to the account.

import type { Hint } from '@frontpage/shared';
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
    const { tour, done, isWhole, ended } = useTourState((state) => state);
    const { has, mark } = useSeen();

    // From the store, not the last render: two events can follow each other at once.
    function send(event: TourEvent) {
        const before = store.getState();
        const hint = seenAfter(before.tour, event);

        store.setState({ tour: tourReducer(before.tour, event), done: null, ended: hint ? [...before.ended, hint] : before.ended });

        // Not saved, it is still over for this visit.
        if (hint)
            void mark(hint);
    }

    function isSeen(hint: Hint): boolean {
        return ended.includes(hint) || has(hint);
    }

    // On from a step, or past a page with none: `controls` as they were before it was done.
    function next(controls: readonly string[]) {
        const isWanted = (stop: NextStop) => store.getState().isWhole || !isSeen(HINT_OF[stop]);
        const canReach = (stop: NextStop) => stop !== 'article' || firstStory() !== null;

        send({ type: 'next', controls, stops: STOPS.filter((stop) => isWanted(stop) && canReach(stop)), changed: false });
    }

    return {
        tour,
        done,
        isSeen,
        send,
        next,
        // The control's menu opened (null), or closed again: `controls` as they were before.
        setDone: (controls: readonly string[] | null) => store.setState({ done: controls }),
        // A page's own tour, from its offer.
        start: (page: TourPage) => {
            store.setState({ isWhole: false });
            send({ type: 'start', page });
        },
        takeTour: () => {
            store.setState({ isWhole: true });
            send({ type: 'start', page: 'front-page' });
        },
        leave: (page: TourPage, hasOpenedStory: boolean) => {
            const pending = store.getState().done;

            // Done, but still saying so: the reader isn't asked to do it again.
            if (pending)
                next(pending);

            send({ type: 'leave', page, hasOpenedStory });
        },
        // Each page of the tour, and whether it is done. `upTo`: the page about to be asked for, none at the goodbye.
        pages: (upTo: TourStop | null) => {
            const ahead = upTo === null ? ALL_PAGES.length : ALL_PAGES.indexOf(upTo);

            return ALL_PAGES.map((page, index) => ({ page, isDone: isWhole ? index < ahead : isSeen(HINT_OF[page]) }));
        },
    };
}
