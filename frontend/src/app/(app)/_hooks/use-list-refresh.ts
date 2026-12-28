// Whether the last refresh of the article list on screen failed while its old articles stay up. Read from the cache's
// events: marking an article as read writes to the list, which would wipe the error from the query's own state.

import type { ItemListResponse } from '@frontpage/shared';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ITEMS_KEY } from '@/lib/query/keys';
import type { ListRefresh } from '../_lib/list-refresh';

export function useListRefresh(): ListRefresh {
    const client = useQueryClient();
    const cache = client.getQueryCache();
    const [failed, setFailed] = useState<{ hash: string; id: number; from: string } | null>(null);
    const shownHash = useSyncExternalStore(
        (onChange) => cache.subscribe(onChange),
        () => cache.find({ queryKey: ITEMS_KEY, type: 'active', exact: false })?.queryHash ?? null,
        () => null,
    );

    useEffect(() => cache.subscribe((event) => {
        if (event.type !== 'updated' || event.query.queryKey[0] !== ITEMS_KEY[0])
            return;

        const { action, query } = event;
        const from = (query.state.data as InfiniteData<ItemListResponse> | undefined)?.pages[0]?.asOf;

        const newId = Date.now();

        // Load more failing says so at the list's end, and a first page that never came has its own card.
        // Load more working leaves the first page as old as it was, and so does marking an article; new articles put in the
        // list bring a newer one.
        if (action.type === 'error' && from && !query.state.fetchMeta?.fetchMore)
            setFailed((before) => ({ hash: query.queryHash, id: before?.id ?? newId, from }));
        else if (action.type === 'success') {
            const isPart = action.manual || query.state.fetchMeta?.fetchMore;

            setFailed((before) => (isPart && (before?.hash !== query.queryHash || before.from === from) ? before : null));
        }
    }), [cache]);

    return {
        failure: failed && failed.hash === shownHash ? failed : null,
        // Joined, not restarted: a shaky connection asks again at each reconnect, and a long list is many requests.
        refresh: () => client.refetchQueries({ queryKey: ITEMS_KEY, type: 'active' }, { cancelRefetch: false }),
    };
}
