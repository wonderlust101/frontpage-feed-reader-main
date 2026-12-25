'use client';

// What the shell hands every screen inside it: the one library, the read and layout actions made from it, and
// how the list on screen's last refresh went.

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useListRefresh } from '../_hooks/use-list-refresh';
import type { ReaderLibrary, SharedLibrary } from '../_hooks/use-reader-library';
import { ListRefreshContext } from '../_lib/list-refresh';
import { LayoutActionsContext, ReadActionsContext, SharedLibraryContext, type LayoutActions, type ReadActions } from '../_lib/shared-library';

interface ReaderProvidersProps {
    library: ReaderLibrary;
    shared: SharedLibrary;
    children: ReactNode;
}

export function ReaderProviders({ library, shared, children }: ReaderProvidersProps) {
    // Made once and calling the latest library when used, so the rows reading them (memo, measured) never redraw for it.
    // Every argument passes through: a dropped one (mark all's `refocus`) fails silently, as a shorter function still types.
    const latestLibrary = useRef(library);
    const [readActions] = useState<ReadActions>(() => ({
        setRead: (...args) => latestLibrary.current.setRead(...args),
        markAllRead: (...args) => latestLibrary.current.markAllRead(...args),
    }));

    useLayoutEffect(() => {
        latestLibrary.current = library;
    });

    const listRefresh = useListRefresh();
    const layoutActions: LayoutActions = { setPageLayout: library.setPageLayout };

    return (
        <SharedLibraryContext value={shared}>
            <ReadActionsContext value={readActions}>
                <LayoutActionsContext value={layoutActions}>
                    <ListRefreshContext value={listRefresh}>{children}</ListRefreshContext>
                </LayoutActionsContext>
            </ReadActionsContext>
        </SharedLibraryContext>
    );
}
