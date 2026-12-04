// Settings › Subscriptions' UI state: the search, the selection (keyed by row, so a row deleted elsewhere drops out and
// the rest stay), folded groups, the rename and confirm in progress, the create form, and what was just announced. One
// store per visit to the page; Next keeps it while the page is hidden, as it kept the state this replaces.

import type { Subscription } from '@frontpage/shared';
import { createStore } from 'zustand/vanilla';
import type { CreateDraft } from '@/features/categories/components/new-category';
import type { ReaderCategory } from '@/features/categories/reader-categories';
import { createStoreContext } from '@/lib/store-context';
import { toggleInSet } from '@/lib/toggle-in-set';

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
    clearSelection: () => void;
    // Rows deleted or unsubscribed leave the selection once the server agrees.
    dropGone: (keys: ReadonlySet<string>) => void;
    setSelecting: (isSelecting: boolean) => void;
    toggleCollapsed: (groupKey: string) => void;
    expandGroup: (groupKey: string) => void;
    startRename: (key: string) => void;
    reopenRename: (refused: RefusedRename) => void;
    endRename: () => void;
    confirm: (next: Confirming) => void;
    setCreating: (isCreating: boolean) => void;
    setCreateDraft: (draft: CreateDraft) => void;
    // Closes the create form and empties it.
    endCreate: () => void;
    announce: (message: string) => void;
}

export interface SettingsState {
    search: string;
    selected: ReadonlySet<string>;
    // The row last ticked or unticked, where focus goes back when the selection is cleared.
    lastToggled: string | null;
    isSelecting: boolean;
    collapsed: ReadonlySet<string>;
    renaming: string | null;
    refused: RefusedRename | null;
    confirming: Confirming;
    isCreating: boolean;
    createDraft: CreateDraft;
    announcement: string;
    actions: SettingsActions;
}

const EMPTY_DRAFT: CreateDraft = { name: '', pickedField: null };

export const { Provider: SettingsStoreProvider, useSelect: useSettings, useStoreApi: useSettingsStore } = createStoreContext(createSettingsStore, 'useSettings');

export function createSettingsStore() {
    return createStore<SettingsState>()((set) => ({
        search: '',
        selected: new Set(),
        lastToggled: null,
        isSelecting: false,
        collapsed: new Set(),
        renaming: null,
        refused: null,
        confirming: null,
        isCreating: false,
        createDraft: EMPTY_DRAFT,
        announcement: '',
        actions: {
            setSearch: (search) => set({ search }),
            toggle: (key) => set((state) => ({ selected: toggleInSet(state.selected, key), lastToggled: key })),
            toggleShown: (shownKeys) =>
                set((state) => {
                    const isAllShown = shownKeys.every((key) => state.selected.has(key));
                    const next = new Set(state.selected);

                    for (const key of shownKeys) {
                        if (isAllShown)
                            next.delete(key);
                        else
                            next.add(key);
                    }

                    return { selected: next };
                }),
            selectAll: (keys) => set((state) => ({ selected: new Set([...state.selected, ...keys]) })),
            clearSelection: () => set({ selected: new Set() }),
            dropGone: (keys) => set((state) => ({ selected: new Set([...state.selected].filter((key) => !keys.has(key))) })),
            setSelecting: (isSelecting) => set({ isSelecting }),
            toggleCollapsed: (groupKey) => set((state) => ({ collapsed: toggleInSet(state.collapsed, groupKey) })),
            expandGroup: (groupKey) => set((state) => ({ collapsed: new Set([...state.collapsed].filter((entry) => entry !== groupKey)) })),
            startRename: (key) => set({ renaming: key, refused: null }),
            reopenRename: (refused) => set({ renaming: refused.key, refused }),
            endRename: () => set({ renaming: null, refused: null }),
            confirm: (next) => set({ confirming: next }),
            setCreating: (isCreating) => set({ isCreating }),
            setCreateDraft: (draft) => set({ createDraft: draft }),
            endCreate: () => set({ isCreating: false, createDraft: EMPTY_DRAFT }),
            announce: (message) => set({ announcement: message }),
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
