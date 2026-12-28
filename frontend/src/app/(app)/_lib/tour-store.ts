// Where the reader is in the tour, for the note on top of a page and the bubble beside its controls. One per reader, made by
// the shell, so it goes along from page to page; after a reload only what the account remembers is left.

import type { Hint } from '@frontpage/shared';
import { createStore } from 'zustand/vanilla';
import type { TourState } from '@/features/hints/tour-state';
import { createStoreContext } from '@/lib/store-context';

export interface TourStoreState {
    tour: TourState;
    // From Take the Tour: every page again, seen or not. A page's own offer only goes on to the ones not seen yet.
    isWhole: boolean;
    // The step on screen has just been done: the controls as they were before.
    done: readonly string[] | null;
    // Over for this visit, whether or not the account could be told.
    ended: readonly Hint[];
}

export const { Provider: TourStoreProvider, useSelect: useTourState, useStoreApi: useTourStore } = createStoreContext(createTourStore, 'useTourState');

export function createTourStore() {
    return createStore<TourStoreState>()(() => ({ tour: { kind: 'idle' }, isWhole: false, done: null, ended: [] }));
}
