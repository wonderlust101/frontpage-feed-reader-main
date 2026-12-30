// Feeds' own layouts, as the reader's list writes them: shown at once, then saved. The caller takes back what is refused.

import type { PageLayout, SetLayoutsRequest, SetLayoutsResponse, UpdateSubscriptionRequest } from '@frontpage/shared';
import type { RequestFailure, RequestResult } from '@/lib/api/browser';
import type { ReaderSubscriptionsAction } from './reader-subscriptions';

type Send = <T = void>(method: 'PUT' | 'PATCH', path: string, body: unknown) => Promise<RequestResult<T>>;

// As the API refuses a change to one.
const NOT_FOLLOWED: RequestFailure = { status: 404, code: 'subscription_not_found', retryable: false };

export function feedLayouts(dispatch: (action: ReaderSubscriptionsAction) => void, send: Send) {
    function showLayout(id: string, layout: PageLayout | null) {
        dispatch({ type: 'layoutSet', ids: [id], layout });
    }

    // Resolves to why the server refused it (null: saved).
    async function setLayout(id: string, layout: PageLayout | null) {
        showLayout(id, layout);

        const { failure } = await send('PATCH', `/${id}`, { layout } satisfies UpdateSubscriptionRequest);

        return failure;
    }

    // Many feeds in one request. Resolves to why one of them wasn't saved (null: it was).
    async function setLayouts(ids: string[], layout: PageLayout | null): Promise<(id: string) => RequestFailure | null> {
        dispatch({ type: 'layoutSet', ids, layout });

        const { data, failure } = await send<SetLayoutsResponse>('PUT', '/layout', { ids, layout } satisfies SetLayoutsRequest);
        const updated = new Set(data?.updated);

        // One unfollowed elsewhere is skipped, not refused.
        return (id) => failure ?? (updated.has(id) ? null : NOT_FOLLOWED);
    }

    return { showLayout, setLayout, setLayouts };
}
