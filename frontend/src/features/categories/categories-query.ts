// The reader's categories with their unread counts, as the query cache reads them.

import type { CategoriesResponse, CategoryListResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { CATEGORIES_KEY, ITEM_COUNTS_KEY } from '@/lib/query/keys';

export const categoriesQuery = queryOptions({
    queryKey: CATEGORIES_KEY,
    queryFn: async ({ client, signal }) => {
        const { counts, ...list } = await apiQuery<CategoriesResponse>('/api/categories', signal);

        // The lists' totals come along (itemCountsQuery): nothing asks for them by themselves.
        client.setQueryData(ITEM_COUNTS_KEY, counts);

        return list as CategoryListResponse;
    },
});
