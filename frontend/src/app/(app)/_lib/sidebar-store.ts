// The signed-in sidebar's UI state: the sort, the open forms and their drafts, which categories show their feeds, the
// dialogs, and the "Saved" flash. One store per reader (made by the shell), so async work reads it as it is now.

import type { Subscription } from '@frontpage/shared';
import { createStore } from 'zustand/vanilla';
import type { RowGroup } from '@/components/app-shell/arrange/arrange-kit';
import type { FieldId } from '@/features/categories/fields';
import { EMPTY_DRAFT, type CreateDraft, type FormProblem, type ReaderCategory } from '@/features/categories/reader-categories';
import type { SidebarSort } from '@/features/categories/sidebar-sort';
import { createStoreContext } from '@/lib/store-context';
import { toggleInSet } from '@/lib/toggle-in-set';

// A row that just changed says so for a moment. `filed`: a feed dropped on the row, whose "Filed" lasts only while the
// feed is still there. `undo`: that drop's Undo, offered on the row for the undo window (RowUndo ends it, not a timer).
// `others`: more rows changed with it (feeds added together). Rows go by their rowId, which a rename leaves alone.
export interface SavedFlash {
    id: string;
    word: string;
    filed?: { id: string; categoryId: string | null };
    undo?: () => void;
    others?: string[];
}

// Since when it shows (ms).
export type ShownFlash = SavedFlash & { since: number };

// The row being renamed (by its rowId), in which group (a pinned feed has a second row under its category), what is typed, the colour
// picked for a category (none until one is), and why the server refused it when the field reopened after a refusal.
export interface RenameState {
    id: string;
    group: RowGroup;
    draft: string;
    field?: FieldId;
    problem?: FormProblem;
}

export interface SidebarActions {
    setSort: (sort: SidebarSort) => void;
    startCreate: () => void;
    // Closes the form and empties it: after a create, or a cancel.
    endCreate: () => void;
    setCreateDraft: (draft: CreateDraft) => void;
    startRename: (id: string, group: RowGroup, name: string) => void;
    setRenameDraft: (draft: string) => void;
    setRenameField: (field: FieldId) => void;
    endRename: () => void;
    reopenRename: (rename: RenameState) => void;
    // A category's id (Uncategorized's is UNCATEGORIZED), so a renamed one stays open.
    toggleExpanded: (categoryId: string) => void;
    expand: (categoryId: string) => void;
    // On a feed's page its category opens, once per page, so the reader can still fold it.
    openPage: (pathname: string, categoryId: string | null) => void;
    confirmDelete: (category: ReaderCategory | null) => void;
    // `askedFrom`: the button that gets the focus back after the question; without one the sidebar's rows do.
    confirmUnsubscribe: (feed: Subscription | null, askedFrom?: HTMLElement) => void;
    showOnRow: (flash: SavedFlash) => void;
    // A refused rename's row said "Saved" when its field closed; it wasn't. Another row's flash stays.
    takeBackSaved: (id: string) => void;
    // The flash's timer goes with the shell, so it never writes to a store no one reads any more.
    dispose: () => void;
}

export interface SidebarState {
    sort: SidebarSort;
    isCreating: boolean;
    // The drafts live here, not in the forms: the panel and the phone drawer each draw the open form, and resizing
    // across them must carry over what was typed.
    createDraft: CreateDraft;
    rename: RenameState | null;
    expanded: ReadonlySet<string>;
    openedFor: string | null;
    deleting: ReaderCategory | null;
    unsubscribing: Subscription | null;
    askedFrom: HTMLElement | undefined;
    saved: ShownFlash | null;
    actions: SidebarActions;
}

// How long a saved row says so.
const SAVED_MS = 2_000;

export const { Provider: SidebarStoreProvider, useSelect: useSidebar, useStoreApi: useSidebarStore } = createStoreContext(createSidebarStore, 'useSidebar');

// `openCategory`: the category the first page opens (a feed's page), so the server draws it open too.
export function createSidebarStore({ sort, pathname, openCategory }: { sort: SidebarSort; pathname: string; openCategory: string | null }) {
    return createStore<SidebarState>()((set, get) => {
        let savedTimer: ReturnType<typeof setTimeout> | undefined;

        return {
            sort,
            isCreating: false,
            createDraft: EMPTY_DRAFT,
            rename: null,
            expanded: new Set(openCategory ? [openCategory] : []),
            openedFor: pathname,
            deleting: null,
            unsubscribing: null,
            askedFrom: undefined,
            saved: null,
            actions: {
                setSort: (next) => set({ sort: next }),
                startCreate: () => set({ isCreating: true }),
                endCreate: () => set({ isCreating: false, createDraft: EMPTY_DRAFT }),
                setCreateDraft: (draft) => set({ createDraft: draft }),
                startRename: (id, group, name) => set({ rename: { id, group, draft: name } }),
                setRenameDraft: (draft) => set((state) => ({ rename: state.rename && { ...state.rename, draft } })),
                setRenameField: (field) => set((state) => ({ rename: state.rename && { ...state.rename, field } })),
                endRename: () => set({ rename: null }),
                reopenRename: (rename) => set({ rename }),
                toggleExpanded: (categoryId) => set((state) => ({ expanded: toggleInSet(state.expanded, categoryId) })),
                expand: (categoryId) => set((state) => (state.expanded.has(categoryId) ? state : { expanded: new Set([...state.expanded, categoryId]) })),
                openPage: (pathname, categoryId) => {
                    if (get().openedFor === pathname)
                        return;

                    set({ openedFor: pathname });

                    if (categoryId)
                        get().actions.expand(categoryId);
                },
                confirmDelete: (category) => set({ deleting: category }),
                confirmUnsubscribe: (feed, askedFrom) => set({ unsubscribing: feed, askedFrom }),
                showOnRow: (flash) => {
                    clearTimeout(savedTimer);
                    set({ saved: { ...flash, since: Date.now() } });

                    if (!flash.undo)
                        savedTimer = setTimeout(() => set({ saved: null }), SAVED_MS);
                },
                takeBackSaved: (id) => set((state) => (state.saved?.id === id ? { saved: null } : state)),
                dispose: () => clearTimeout(savedTimer),
            },
        };
    });
}

// A form or dialog is open: a rename refused now would take the reader away from it.
export function isSidebarBusy(state: SidebarState): boolean {
    return state.isCreating || state.rename !== null || state.deleting !== null || state.unsubscribing !== null;
}
