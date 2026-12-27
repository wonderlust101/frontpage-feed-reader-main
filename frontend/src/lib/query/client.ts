// The query cache's rules for the reader's lists: fresh for 30 seconds, read again on return, reconnect or a page that
// shows them, but never while a write is in flight (a list read then could bring back what the write just changed).

import 'client-only';
import { QueryCache, QueryClient } from '@tanstack/react-query';
import { RequestError } from '../api/browser';
import { endSession } from '../full-page-load';
import { ITEM_KEY, ITEMS_KEY, type ListKey } from './keys';

const STALE_MS = 30_000;

// A read that fails for a reason that can pass (a 5xx, a dropped connection) is tried this many more times. Offline it
// fails at once, so the reader sees why without waiting out the retries.
const READ_RETRIES = 2;

// One per browser tab and visitor, made where their pages start (ReaderSession, GuestShell), never at module level: on
// the server, a module-level cache would be shared by every request. A guest has no session, so a 401 ends none.
export function createQueryClient({ isGuest = false }: { isGuest?: boolean } = {}): QueryClient {
    const client: QueryClient = new QueryClient({
        queryCache: new QueryCache({
            onError: (error) => {
                if (!isGuest && error instanceof RequestError && error.failure.status === 401)
                    endSession();
            },
        }),
        defaultOptions: {
            queries: {
                staleTime: STALE_MS,
                refetchOnMount: isQuiet,
                refetchOnWindowFocus: isQuiet,
                refetchOnReconnect: isQuiet,
                retry: (failureCount, error) =>
                    failureCount < READ_RETRIES && error instanceof RequestError && error.failure.retryable && !error.failure.offline,
            },
            // A write fails at once offline and is never repeated on its own: the reader decides (Try again).
            mutations: { networkMode: 'always', retry: false },
        },
    });

    function isQuiet() {
        return client.isMutating() === 0;
    }

    return client;
}

// While the account is being deleted, and for good once it is: a list's 401 would leave before the reader is told. Returns
// what puts the rule back, for a delete that failed.
export function holdEndingSession(client: QueryClient): () => void {
    const { config } = client.getQueryCache();
    const { onError } = config;

    config.onError = undefined;

    return () => {
        config.onError = onError;
    };
}

// Asks for a list again (the article lists bring the cached articles along). During a write it is only marked stale,
// and the next return to the tab reads it.
export async function reloadList(client: QueryClient, key: ListKey): Promise<void> {
    const refetchType = client.isMutating() === 0 ? 'active' : 'none';

    await Promise.all([
        client.invalidateQueries({ queryKey: key, refetchType }),
        key === ITEMS_KEY && client.invalidateQueries({ queryKey: ITEM_KEY, refetchType }),
    ]);
}
