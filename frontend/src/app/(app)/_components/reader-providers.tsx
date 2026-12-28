'use client';

// What the shell hands every screen inside it: the one library, the read and layout actions made from it, and
// how the list on screen's last refresh went, this visit's follows, Discover, and the tour with its guide.

import { useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DiscoverStoreProvider } from '@/features/discover/discover-store';
import { useListRefresh } from '../_hooks/use-list-refresh';
import type { ReaderLibrary, SharedLibrary } from '../_hooks/use-reader-library';
import { FollowStoreProvider } from '../_lib/follow-store';
import { ListRefreshContext } from '../_lib/list-refresh';
import { LayoutActionsContext, ReadActionsContext, SharedLibraryContext, type LayoutActions, type ReadActions } from '../_lib/shared-library';
import { TourStoreProvider } from '../_lib/tour-store';
import { TourLoader } from './tour-loader';

interface ReaderProvidersProps {
    library: ReaderLibrary;
    shared: SharedLibrary;
    // The reader's id while their email isn't verified, else null.
    verifyFor: string | null;
    children: ReactNode;
}

export function ReaderProviders({ library, shared, verifyFor, children }: ReaderProvidersProps) {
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

    const client = useQueryClient();
    const listRefresh = useListRefresh();
    const layoutActions: LayoutActions = { setPageLayout: library.setPageLayout };

    return (
        <SharedLibraryContext value={shared}>
            <ReadActionsContext value={readActions}>
                <LayoutActionsContext value={layoutActions}>
                    <ListRefreshContext value={listRefresh}>
                        <FollowStoreProvider init={client}>
                            <DiscoverStoreProvider>
                                <TourStoreProvider init={verifyFor}>
                                    {children}
                                    <TourLoader />
                                </TourStoreProvider>
                            </DiscoverStoreProvider>
                        </FollowStoreProvider>
                    </ListRefreshContext>
                </LayoutActionsContext>
            </ReadActionsContext>
        </SharedLibraryContext>
    );
}
