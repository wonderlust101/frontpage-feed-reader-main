'use client';

// Follows catalogue feeds, one or many in a request, and undoes a follow, keeping the reader's cached list in step. The
// caller reads the counts again (reloadCounts) and says what happened.

import type {
    FollowCatalogueRequest,
    FollowCatalogueResponse,
    RemoveSubscriptionsRequest,
    RemoveSubscriptionsResponse,
    Subscription,
    SubscriptionListResponse,
} from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import { apiRequest, type RequestFailure, type RequestResult } from '@/lib/api/browser';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { SUBSCRIPTIONS_ONLY } from '@/lib/query/keys';
import { readerSubscriptionsReducer, type ReaderSubscriptionsAction } from '../reader-subscriptions';
import { subscriptionsQuery } from '../subscriptions-query';

// `client`: the reader's own cache, which isn't the nearest one on a page that has its own.
export function useCatalogueFollows(client: QueryClient) {
    const write = useListWrite(SUBSCRIPTIONS_ONLY, undefined, client);

    function dispatch(action: ReaderSubscriptionsAction) {
        client.setQueryData(subscriptionsQuery.queryKey, (list) => list && readerSubscriptionsReducer(list, action));
    }

    // The reader's feeds as the server has them, for a request whose answer got lost (a timeout, a dropped connection): it may
    // have gone through. Asked for on its own, since the cached list isn't read while another feed's change is on its way.
    async function askServer(): Promise<Subscription[] | undefined> {
        const { data } = await apiRequest<SubscriptionListResponse>('GET', '/api/subscriptions');

        return data?.subscriptions;
    }

    // All of them, or none.
    async function follow(feedIds: string[]): Promise<RequestResult<FollowCatalogueResponse>> {
        let result = await write<FollowCatalogueResponse>('POST', '/api/subscriptions/catalogue', { feedIds } satisfies FollowCatalogueRequest);

        if (result.failure?.status === 0) {
            const subscriptions = (await askServer())?.filter((subscription) => feedIds.includes(subscription.feedId));

            // What it made went with the answer.
            if (subscriptions?.length === feedIds.length)
                result = { data: { subscriptions, newCategoryIds: [], newSubscriptionIds: [] }, failure: null };
        }

        if (result.failure)
            return result;

        dispatch({ type: 'restored', subscriptions: result.data.subscriptions });

        // A list not read yet was asked for before the follow, so it would arrive without them: it is asked for afresh.
        if (!client.getQueryData(subscriptionsQuery.queryKey))
            await client.resetQueries({ queryKey: subscriptionsQuery.queryKey });

        return result;
    }

    // `emptyCategoryIds`: the categories that go too if the feed was their last. Resolves to why it couldn't, or null (a 404:
    // already gone).
    async function undo(subscriptionId: string, emptyCategoryIds: string[]): Promise<RequestFailure | null> {
        const body = { ids: [subscriptionId], emptyCategoryIds } satisfies RemoveSubscriptionsRequest;
        const { failure } = await write<RemoveSubscriptionsResponse>('POST', '/api/subscriptions/delete', body);

        if (failure && failure.status !== 404) {
            const subscriptions = failure.status === 0 ? await askServer() : undefined;

            if (!subscriptions || subscriptions.some((subscription) => subscription.id === subscriptionId))
                return failure;
        }

        dispatch({ type: 'removed', ids: [subscriptionId] });

        return null;
    }

    return { follow, undo };
}
