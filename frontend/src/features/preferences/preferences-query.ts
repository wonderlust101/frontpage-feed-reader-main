// The reader's page layouts, as the query cache reads them.

import type { PreferencesResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { PREFERENCES_KEY } from '@/lib/query/keys';

export const preferencesQuery = queryOptions({
    queryKey: PREFERENCES_KEY,
    queryFn: ({ signal }) => apiQuery<PreferencesResponse>('/api/preferences', signal),
});
