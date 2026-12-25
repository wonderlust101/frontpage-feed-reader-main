// Whether the article list on screen has nothing to show because its read failed (still true while it is read again).

import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { ITEMS_KEY } from '@/lib/query/keys';

export function useArticlesFailed(): boolean {
    const cache = useQueryClient().getQueryCache();
    const hasFailed = () =>
        cache.findAll({ queryKey: ITEMS_KEY, type: 'active' }).some(({ state }) => state.data === undefined && state.errorUpdatedAt > 0);

    return useSyncExternalStore((onChange) => cache.subscribe(onChange), hasFailed, () => false);
}
