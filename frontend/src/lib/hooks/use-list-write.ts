// Every write the reader's lists make: it cancels reads already on their way (asked before the write, they'd undo it),
// counts as in flight (no refetch until it settles), and sends the reader to sign in on a 401. Failures are data.

import 'client-only';
import { useMutation, useQueryClient, type MutationKey, type Query, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { apiRequest, type Method, type RequestResult } from '../api/browser';
import { endSession } from '../full-page-load';
import { readOnceQuiet } from '../query/client';
import type { ListKey } from '../query/keys';

// `signal` cancels the write (the reader pressed Cancel); it then fails with status 0, like a lost connection.
export type Send = <T = void>(method: Method, path: string, body?: unknown, options?: WriteOptions) => Promise<RequestResult<T>>;

interface WriteOptions { timeoutMs?: number; signal?: AbortSignal }

interface WriteRequest {
    method: Method;
    path: string;
    body?: unknown;
    options?: WriteOptions;
}

// The cache's name for these writes; `isMutating` with it counts the ones in flight.
export function writeKey(keys: readonly ListKey[], tag?: string): MutationKey {
    return tag ? ['write', ...keys, tag] : ['write', ...keys];
}

// `tag` sets these writes apart in the cache's count, e.g. a category reorder that waits for the one before it.
// `owner`: the cache these lists are in, where it isn't the nearest one.
export function useListWrite(keys: readonly ListKey[], tag?: string, owner?: QueryClient): Send {
    const client = useQueryClient(owner);
    const { mutateAsync } = useMutation({
        mutationKey: writeKey(keys, tag),
        mutationFn: async ({ method, path, body, options }: WriteRequest) => {
            const timeout = options?.timeoutMs === undefined ? undefined : { timeoutMs: options.timeoutMs };
            const result = await apiRequest<unknown>(method, path, body, options?.signal, timeout);

            if (result.failure?.status === 401)
                endSession();

            return result;
        },
    }, client);

    // Kept by hand: Next's build leaves this file out of the React Compiler (seen in its output), and every list hook builds
    // its actions on this function, so a new one each render would redraw the sidebar's rows.
    return useCallback(<T>(method: Method, path: string, body?: unknown, options?: WriteOptions) => {
        // Before the write starts, not inside it: a read landing in between would overwrite the change already showing. A
        // list's first read is left alone: with nothing to show yet, cancelling it would leave the skeleton up.
        for (const queryKey of keys) {
            const reads = { queryKey, predicate: (query: Query) => query.state.data !== undefined };

            // What it was asked for is still wanted: a feed just followed, its category's count.
            if (client.isFetching(reads) > 0)
                readOnceQuiet(client, queryKey);

            void client.cancelQueries(reads);
        }

        // The cache stores results untyped; the caller names what this path answers, as with apiRequest.
        return mutateAsync({ method, path, body, options }) as Promise<RequestResult<T>>;
    }, [client, keys, mutateAsync]);
}
