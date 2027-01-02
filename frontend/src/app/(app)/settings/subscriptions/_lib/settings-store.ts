// Settings › Subscriptions' UI state: search, selection, the row arrived at, folds, the rename and confirm in progress,
// the create form and the last announcement. One store per visit; Next keeps it while the page is hidden.

import type { Subscription } from '@frontpage/shared';
import { createStore } from 'zustand/vanilla';
import { EMPTY_DRAFT, type CreateDraft, type ReaderCategory } from '@/features/categories/reader-categories';
import { createStoreContext } from '@/lib/store-context';

export type Confirming = { kind: 'unsubscribe'; feeds: Subscription[] } | { kind: 'delete'; categories: ReaderCategory[] } | null;

// A rename the server refused, reopened with what was typed and why.
export interface RefusedRename {
    key: string;
    draft: string;
    error: string;
}

export interface SettingsActions {
    setSearch: (search: string) => void;
    toggle: (key: string) => void;
    // Every row shown, or, once they all are, none of them; rows outside the view keep their state.
    toggleShown: (shownKeys: string[]) => void;
    selectAll: (keys: string[]) => void;
    // Ticked by the tour, so its last step has a bar to show: the reader's own first press lets go of them.
    tickForTour: (keys: string[]) => void;
    clearSelection: () => void;
    // Rows deleted or unsubscribed leave the selection once the server agrees.
    dropGone: (keys: ReadonlySet<string>) => void;
    setSelecting: (isSelecting: boolean) => void;
    setArrived: (key: string | null) => void;
    startRename: (key: string) => void;
    reopenRename: (refused: RefusedRename) => void;
    endRename: () => void;
    confirm: (next: Confirming) => void;
    setCreating: (isCreating: boolean) => void;
    // Opens the create form for feeds that move into the category once it is made (Move to › New category…): a row's own, or
    // whatever is ticked by then.
    createFor: (feeds: Subscription[] | 'ticked') => void;
    setCreateDraft: (draft: CreateDraft) => void;
    // Closes the create form and empties it.
    endCreate: () => void;
    announce: (message: string) => void;
}

export interface SettingsState {
    search: string;
    selected: ReadonlySet<string>;
    // Those of `selected` the reader never chose.
    tickedByTour: readonly string[];
    // The row last ticked or unticked, where focus goes back when the selection is cleared.
    lastToggled: string | null;
    isSelecting: boolean;
    // The row a "Manage in Settings" link opened on: tinted until the reader moves on (focus, a tick, a search, a sort).
    arrivedKey: string | null;
    renaming: string | null;
    refused: RefusedRename | null;
    confirming: Confirming;
    isCreating: boolean;
    // Moves on as the create form opens or closes, so a category made for a form given up leaves the next one alone.
    createTurn: number;
    // The feeds the category being made takes, or null for a plain New category.
    moveAfterCreate: Subscription[] | 'ticked' | null;
    createDraft: CreateDraft;
    announcement: string;
    actions: SettingsActions;
}

export const { Provider: SettingsStoreProvider, useSelect: useSettings, useStoreApi: useSettingsStore } = createStoreContext(createSettingsStore, 'useSettings');

export function createSettingsStore() {
    return createStore<SettingsState>()((set) => ({
        search: '',
        selected: new Set(),
        tickedByTour: [],
        lastToggled: null,
        isSelecting: false,
        arrivedKey: null,
        renaming: null,
        refused: null,
        confirming: null,
        isCreating: false,
        createTurn: 0,
        moveAfterCreate: null,
        createDraft: EMPTY_DRAFT,
        announcement: '',
        actions: {
            setSearch: (search) => set({ search, arrivedKey: null }),
            toggle: (key) => set((state) => {
                const own = withoutTours(state);

                if (!state.selected.has(key))
                    own.add(key);
                else
                    own.delete(key);

                return { selected: own, tickedByTour: [], lastToggled: key, arrivedKey: null };
            }),
            toggleShown: (shownKeys) =>
                set((state) => {
                    const isAllShown = shownKeys.every((key) => state.selected.has(key));
                    const next = withoutTours(state);

                    for (const key of shownKeys) {
                        if (isAllShown)
                            next.delete(key);
                        else
                            next.add(key);
                    }

                    return { selected: next, tickedByTour: [], arrivedKey: null };
                }),
            selectAll: (keys) => set((state) => ({ selected: new Set([...state.selected, ...keys]), arrivedKey: null })),
            tickForTour: (keys) => set({ selected: new Set(keys), tickedByTour: keys }),
            clearSelection: () => set({ selected: new Set(), tickedByTour: [] }),
            dropGone: (keys) => set((state) => ({ selected: new Set([...state.selected].filter((key) => !keys.has(key))) })),
            setSelecting: (isSelecting) => set({ isSelecting }),
            setArrived: (arrivedKey) => set({ arrivedKey }),
            startRename: (key) => set({ renaming: key, refused: null }),
            reopenRename: (refused) => set({ renaming: refused.key, refused }),
            endRename: () => set({ renaming: null, refused: null }),
            confirm: (next) => set({ confirming: next }),
            setCreating: (isCreating) => set((state) => ({ isCreating, createTurn: state.createTurn + 1, moveAfterCreate: null })),
            createFor: (feeds) => set((state) => ({ isCreating: true, createTurn: state.createTurn + 1, moveAfterCreate: feeds })),
            setCreateDraft: (draft) => set({ createDraft: draft }),
            endCreate: () => set((state) => ({ isCreating: false, createTurn: state.createTurn + 1, moveAfterCreate: null, createDraft: EMPTY_DRAFT })),
            // The same words twice running gain a no-break space, so the region's text still changes and is read again.
            announce: (message) => set((state) => ({ announcement: state.announcement === message ? `${message}\u00a0` : message })),
        },
    }));
}

// The store's actions never change, so this never redraws its caller.
export function useSettingsActions(): SettingsActions {
    return useSettings((state) => state.actions);
}

// A form or dialog is open: a rename refused now would take the reader away from it.
export function isSettingsBusy(state: SettingsState): boolean {
    return state.isCreating || state.renaming !== null || state.confirming !== null;
}

// The ticks without the tour's examples, which go with the reader's own first one, whichever box it is.
function withoutTours({ selected, tickedByTour }: SettingsState): Set<string> {
    return new Set([...selected].filter((key) => !tickedByTour.includes(key)));
}
