'use client';

// Follows catalogue feeds, one or many in a request, and undoes a follow, keeping the reader's cached list in step. The
// caller reads the counts again (reloadCounts) and says what happened.

import type { FollowCatalogueRequest, FollowCatalogueResponse, RemoveSubscriptionsRequest, RemoveSubscriptionsResponse } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import type { RequestFailure, RequestResult } from '@/lib/api/browser';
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

    // All of them, or none.
    async function follow(feedIds: string[]): Promise<RequestResult<FollowCatalogueResponse>> {
        const result = await write<FollowCatalogueResponse>('POST', '/api/subscriptions/catalogue', { feedIds } satisfies FollowCatalogueRequest);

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

        if (failure && failure.status !== 404)
            return failure;

        dispatch({ type: 'removed', ids: [subscriptionId] });

        return null;
    }

    return { follow, undo };
}
