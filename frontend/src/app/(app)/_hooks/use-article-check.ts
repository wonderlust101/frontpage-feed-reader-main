// While a list is on screen, asks every 15 minutes whether articles have arrived: the sidebar's counts are read again, and
// the lists' totals only when there are more. The server collects feeds about that often, so sooner would find nothing new.

import type { CategoryListResponse } from '@frontpage/shared';
import { focusManager, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { CATEGORIES_KEY, ITEM_COUNTS_KEY } from '@/lib/query/keys';

export const ARTICLE_CHECK_MS = 15 * 60_000;

// Its own timer, not the query's refetchInterval, which can't skip a turn while a write is saving (lib/query/client.ts).
// Coming back to the tab reads both anyway.
export function useArticleCheck(): void {
    const client = useQueryClient();

    useEffect(() => {
        const timer = setInterval(() => void check(client), ARTICLE_CHECK_MS);

        return () => clearInterval(timer);
    }, [client]);
}

async function check(client: QueryClient): Promise<void> {
    // Offline needs no word here: the cache holds a read until the connection is back.
    if (!focusManager.isFocused() || client.isMutating() > 0)
        return;

    const before = articleTotal(client);

    await client.refetchQueries({ queryKey: CATEGORIES_KEY, type: 'active' }, { cancelRefetch: false });

    if (articleTotal(client) > before)
        await client.refetchQueries({ queryKey: ITEM_COUNTS_KEY, type: 'active' }, { cancelRefetch: false });
}

function articleTotal(client: QueryClient): number {
    return client.getQueryData<CategoryListResponse>(CATEGORIES_KEY)?.itemTotal ?? 0;
}
