// The reader's categories with their unread counts, as the query cache reads them.

import type { CategoryListResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { CATEGORIES_KEY } from '@/lib/query/keys';

export const categoriesQuery = queryOptions({
    queryKey: CATEGORIES_KEY,
    queryFn: ({ signal }) => apiQuery<CategoryListResponse>('/api/categories', signal),
});
