// The query cache's rules for the reader's lists: fresh for 30 seconds, read again on return, reconnect or a page that
// shows them, but never while a write is in flight (a list read then could bring back what the write just changed).

import 'client-only';
import { QueryCache, QueryClient } from '@tanstack/react-query';
import { RequestError, type RequestFailure } from '../api/browser';
import { endSession } from '../full-page-load';
import { CATEGORIES_KEY, ITEM_KEY, ITEMS_KEY, PREFERENCES_KEY, type ListKey } from './keys';

export const STALE_MS = 30_000;

// A read that fails for a reason that can pass (a 5xx, a dropped connection) is tried this many more times. Offline it
// fails at once, and after its time limit too: the reader has waited 10 seconds by then, and three times that says less.
const READ_RETRIES = 2;

function canPassSoon({ retryable, offline, timedOut }: RequestFailure): boolean {
    return retryable && !offline && !timedOut;
}

// How many deletes of the account hold back the 401 rule, per cache. A count, because two can overlap.
const holds = new WeakMap<QueryClient, number>();

// One per browser tab and visitor, made where their pages start (ReaderSession, GuestShell), never at module level: on
// the server, a module-level cache would be shared by every request. A guest has no session, so a 401 ends none.
export function createQueryClient({ isGuest = false }: { isGuest?: boolean } = {}): QueryClient {
    const client: QueryClient = new QueryClient({
        queryCache: new QueryCache({
            onError: (error) => {
                if (!isGuest && !holds.get(client) && error instanceof RequestError && error.failure.status === 401)
                    endSession();
            },
        }),
        defaultOptions: {
            queries: {
                staleTime: STALE_MS,
                refetchOnMount: isQuiet,
                refetchOnWindowFocus: isQuiet,
                refetchOnReconnect: isQuiet,
                retry: (failureCount, error) => failureCount < READ_RETRIES && error instanceof RequestError && canPassSoon(error.failure),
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
// what takes this hold back, for a delete that failed.
export function holdEndingSession(client: QueryClient): () => void {
    let held = true;

    holds.set(client, (holds.get(client) ?? 0) + 1);

    return () => {
        if (held)
            holds.set(client, holds.get(client)! - 1);

        held = false;
    };
}

// Asks for a list again (the article lists bring the cached articles along). During a write it waits until the writes have
// ended: a read then could bring back what the write just changed.
export async function reloadList(client: QueryClient, key: ListKey): Promise<void> {
    const isWaiting = isHeldBack(client, key);
    const refetchType = isWaiting ? 'none' : 'active';

    if (isWaiting)
        readOnceQuiet(client, key);

    await Promise.all([
        client.invalidateQueries({ queryKey: key, refetchType }),
        key === ITEMS_KEY && client.invalidateQueries({ queryKey: ITEM_KEY, refetchType }),
    ]);
}

// The lists to read again once no write is on its way. Kept here, as the cache forgets it: a write's answer put in a list
// makes the list count as fresh.
const waitingToRead = new WeakMap<QueryClient, Set<ListKey>>();

// Has a list read again, once, after the writes now on their way: a reload asked for meanwhile, or one a write cancelled.
export function readOnceQuiet(client: QueryClient, key: ListKey) {
    const waiting = waitingToRead.get(client);

    if (waiting) {
        waiting.add(key);

        return;
    }

    const keys = new Set([key]);

    waitingToRead.set(client, keys);

    const stop = client.getMutationCache().subscribe(() => {
        // A moment later: a write waiting for this one's turn begins right after it.
        setTimeout(() => {
            if (waitingToRead.get(client) !== keys || [...keys].some((list) => isHeldBack(client, list)))
                return;

            waitingToRead.delete(client);
            stop();

            for (const list of keys) {
                if (list === ITEMS_KEY)
                    [ITEMS_KEY, ITEM_KEY].forEach((queryKey) => void client.refetchQueries({ queryKey, type: 'active', predicate: (query) => query.state.isInvalidated }));
                else
                    void client.refetchQueries({ queryKey: list, type: 'active' });
            }
        });
    });
}

// A write of the preferences alone changes nothing in another list: a tip closed by following a feed is saved as the feed's
// new category is asked for.
function isHeldBack(client: QueryClient, key: ListKey): boolean {
    const preferences = client.isMutating({ mutationKey: ['write', PREFERENCES_KEY], exact: true });

    return client.isMutating() > (key === PREFERENCES_KEY ? 0 : preferences);
}

// Feeds were followed, moved or left: each list holds other articles, and the counts and totals are others. Resolves once
// the categories are in, whose names a caller may be waiting for; the totals come with them.
export async function reloadCounts(client: QueryClient): Promise<void> {
    void reloadList(client, ITEMS_KEY);

    await reloadList(client, CATEGORIES_KEY);
}
