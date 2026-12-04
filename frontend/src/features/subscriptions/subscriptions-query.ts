// The reader's subscriptions, as the query cache reads them.

import type { SubscriptionListResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { SUBSCRIPTIONS_KEY } from '@/lib/query/keys';

export const subscriptionsQuery = queryOptions({
    queryKey: SUBSCRIPTIONS_KEY,
    queryFn: ({ signal }) => apiQuery<SubscriptionListResponse>('/api/subscriptions', signal),
});
