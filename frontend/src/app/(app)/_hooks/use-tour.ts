'use client';

// The tour as the note, the guide and the account menu use it: where it is, and what the reader does with it. The rules
// (tour-state.ts) say what comes of that; what is over is saved to the account.

import type { Hint } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import { FEEDS_NEEDED } from '@/features/hints/due-hint';
import { ROUTE, seenAfter, tourReducer, type TourEvent } from '@/features/hints/tour-state';
import type { TipPage } from '@/features/hints/tips';
import { HINT_OF, type NextStop, type TourPage, type TourStop } from '@/features/hints/tour-steps';
import { useSeen } from '@/features/preferences/hooks/use-seen';
import { READER_SOURCE } from '../_lib/reader-source';
import { firstStory } from '../_lib/tour-pages';
import { useTourState, useTourStore } from '../_lib/tour-store';

const ALL_PAGES: readonly TourStop[] = ['front-page', ...ROUTE];

export function useTour() {
    const store = useTourStore();
    const client = useQueryClient();
    const { tour, done, isWhole, finished, story, ended, hasMoved } = useTourState((state) => state);
    const { has, mark } = useSeen();

    // From the store, not the last render: two events can follow each other at once.
    function send(event: TourEvent) {
        const before = store.getState();
        const hint = seenAfter(before.tour, event);

        store.setState({ tour: tourReducer(before.tour, event), done: null, finished: hint ? [...before.finished, hint] : before.finished });

        // An email notice that isn't up there stays away until the reader comes back to the page.
        if ((event.type === 'start' || event.type === 'decline') && event.page === 'front-page')
            store.setState(({ verifyNotice }) => ({ verifyNotice: verifyNotice ?? 'held' }));

        if (hint)
            remember(hint);
    }

    // Not saved, it is still over for this visit.
    function remember(hint: Hint) {
        store.setState(({ ended }) => ({ ended: [...ended, hint] }));
        void mark(hint);
    }

    function isSeen(hint: Hint): boolean {
        return ended.includes(hint) || has(hint);
    }

    // On from a step, or past a page with none: `controls` as they were before it was done.
    function next(controls: readonly string[]) {
        const isWanted = (stop: NextStop) => store.getState().isWhole || !isSeen(HINT_OF[stop]);

        send({ type: 'next', controls, stops: ROUTE.filter((stop) => isWanted(stop) && canReach(stop)) });
    }

    // How many pages a tour from the front page's offer has, that one included. `controls`: null until the page has settled,
    // as only then it tells whether there is a story to open.
    function pagesAhead(controls: readonly string[] | null): number {
        return 1 + ROUTE.filter((stop) => !isSeen(HINT_OF[stop]) && (!controls || canReach(stop))).length;
    }

    // Whether the tour has something to show there.
    function canReach(stop: NextStop): boolean {
        switch (stop) {
            case 'article':
                return store.getState().story !== null || firstStory() !== null;
            case 'subscriptions':
                return (client.getQueryData(READER_SOURCE.subscriptions.queryKey)?.subscriptions.length ?? 0) >= FEEDS_NEEDED.subscriptions;
            default:
                return true;
        }
    }

    return {
        tour,
        done,
        story,
        hasMoved,
        isSeen,
        send,
        next,
        pagesAhead,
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
        leave: (page: TourStop | null, hasOpenedStory: boolean) => {
            const pending = store.getState().done;

            if (page === 'front-page')
                store.setState(({ verifyNotice }) => ({ verifyNotice: verifyNotice === 'held' ? null : verifyNotice }));

            // Done, but still saying so: the reader isn't asked to do it again.
            if (pending)
                next(pending);

            // Done with the page too (the search led away): what comes after it is said where the reader is now.
            if (!pending || store.getState().tour.kind === 'running')
                send({ type: 'leave', page, hasOpenedStory });
        },
        // The guide couldn't be loaded: no tour runs or is offered for this visit, and the account isn't told.
        giveUp: () => store.setState({ tour: { kind: 'idle' }, done: null, ended: ALL_PAGES.map((page) => HINT_OF[page]) }),
        // Got It, or doing what the tip says.
        closeTip: (page: TipPage) => remember(HINT_OF[page]),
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
