'use client';

// An article list shown again (remounted, or back from a hidden page) starts over from a fresh first page when its data
// is over 5 minutes old or a write marked it out of date. While it stays shown, it never moves.

import { hashKey, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect } from 'react';
import { itemsKey, type ItemScope } from '@/features/items/items-query';

const FRESH_FOR_MS = 5 * 60_000;

export function useFreshOnReturn(scope: ItemScope, unreadOnly = false): void {
    const client = useQueryClient();
    // A string, so the effect runs on mount and when a hidden page shows again, never on a redraw with a new scope object.
    const hash = hashKey(itemsKey(scope, unreadOnly));

    useEffect(() => {
        const query = client.getQueryCache().get(hash);

        if (!query || query.state.fetchStatus !== 'idle' || query.state.data === undefined)
            return;

        if (!query.state.isInvalidated && Date.now() - query.state.dataUpdatedAt <= FRESH_FOR_MS)
            return;

        client.setQueryData<InfiniteData<unknown, unknown>>(query.queryKey, (data) =>
            data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) });
        void client.refetchQueries({ queryKey: query.queryKey, exact: true });
    }, [client, hash]);
}
