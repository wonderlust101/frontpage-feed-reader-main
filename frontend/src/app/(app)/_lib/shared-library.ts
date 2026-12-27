// The one reader library the shell makes, for the screens inside it: each screen takes its actions with its own focus,
// and the read actions (which move no focus) come on their own, so rows reading them don't redraw when a list changes.

import type { ItemSummary, PageLayout } from '@frontpage/shared';
import { createContext, use } from 'react';
import type { ScopeIds } from '@/features/items/items-query';
import type { LibraryFocus, ReaderLibrary, SharedLibrary } from '../_hooks/use-reader-library';

export interface ReadActions {
    setRead: (items: ItemSummary[], isRead: boolean) => Promise<boolean>;
    markAllRead: (scope: ScopeIds, name: string, refocus?: () => void, marking?: number | null) => Promise<boolean>;
}

// For a screen that places focus itself (a header's rename, a layout's refocus): the library's changes move none.
export const NO_FOCUS: LibraryFocus = { categories: () => {}, feeds: () => {}, home: () => {} };

// A page's layout change: the one library write a list screen makes besides reading, so a shell can provide its own.
export interface LayoutActions {
    setPageLayout: (scope: ScopeIds, layout: PageLayout | null, refocus?: () => void) => Promise<boolean>;
}

export const SharedLibraryContext = createContext<SharedLibrary | null>(null);

export const ReadActionsContext = createContext<ReadActions | null>(null);

export const LayoutActionsContext = createContext<LayoutActions | null>(null);

// The shell's library with focus landing on the calling screen's rows after a change.
export function useScreenLibrary(focus: LibraryFocus): ReaderLibrary {
    const library = use(SharedLibraryContext);

    if (!library)
        throw new Error('useScreenLibrary must be used inside the reader shell');

    return library.withFocus(focus);
}

export function useReadActions(): ReadActions {
    const actions = use(ReadActionsContext);

    if (!actions)
        throw new Error('useReadActions must be used inside the reader shell');

    return actions;
}

export function useLayoutActions(): LayoutActions {
    const actions = use(LayoutActionsContext);

    if (!actions)
        throw new Error('useLayoutActions must be used inside a shell that provides layout actions');

    return actions;
}
