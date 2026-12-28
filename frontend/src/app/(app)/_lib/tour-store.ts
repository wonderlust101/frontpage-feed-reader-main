// Where the reader is in the tour, for the note on top of a page and the bubble beside its controls. One per reader, made by
// the shell, so it goes along from page to page; after a reload only what the account remembers is left.

import type { Hint } from '@frontpage/shared';
import type { Route } from 'next';
import { createStore } from 'zustand/vanilla';
import type { TourState } from '@/features/hints/tour-state';
import type { TourPage } from '@/features/hints/tour-steps';
import { createStoreContext } from '@/lib/store-context';

export interface TourStoreState {
    tour: TourState;
    // From Take the Tour: every page again, seen or not. A page's own offer only goes on to the ones not seen yet.
    isWhole: boolean;
    // The pages finished since Take the Tour.
    finished: readonly Hint[];
    // The step on screen has just been done: the controls as they were before.
    done: readonly string[] | null;
    // The front page's first story as its last step was done: the search it asks for may lead away from the list.
    story: Route | null;
    // Over for this visit, whether or not the account could be told.
    ended: readonly Hint[];
    // The pages whose offer a screen reader has been told of.
    told: readonly TourPage[];
    // Feeds are no longer as they were when the Subscriptions tour began.
    hasMoved: boolean;
    // Add Feed is open, with room for its tip.
    isAddingFeed: boolean;
    // The reader whose "Verify your email" was still to close as the shell was drawn.
    verifyFor: string | null;
    // Whether the front page has shown it on this visit, or holds it back until the reader opens the page again.
    verifyNotice: 'up' | 'held' | null;
}

export const { Provider: TourStoreProvider, useSelect: useTourState, useStoreApi: useTourStore } = createStoreContext(createTourStore, 'useTourState');

export function createTourStore(verifyFor: string | null) {
    return createStore<TourStoreState>()(() => ({
        tour: { kind: 'idle' },
        isWhole: false,
        finished: [],
        done: null,
        story: null,
        ended: [],
        told: [],
        hasMoved: false,
        isAddingFeed: false,
        verifyFor,
        verifyNotice: null,
    }));
}
