// Every write the reader's lists make goes through here. It stops any read of those lists already on its way (its
// answer was asked before this write, so it would undo it), counts as a write in flight (so no refetch starts until it
// settles), and sends the reader to sign in when the session has ended. Failures come back as data, as from apiRequest.

import 'client-only';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest, type Method, type RequestResult } from './api-request';
import { loadSignIn } from './full-page-load';
import type { ListKey } from './query-keys';

export type Send = <T = void>(method: Method, path: string, body?: unknown) => Promise<RequestResult<T>>;

interface WriteRequest {
    method: Method;
    path: string;
    body?: unknown;
}

// `tag` sets these writes apart in the cache's count, e.g. a category reorder that waits for the one before it.
export function useListWrite(keys: readonly ListKey[], tag?: string): Send {
    const client = useQueryClient();
    const { mutateAsync } = useMutation({
        mutationKey: tag ? ['write', ...keys, tag] : ['write', ...keys],
        mutationFn: async ({ method, path, body }: WriteRequest) => {
            const result = await apiRequest<unknown>(method, path, body);

            if (result.failure?.status === 401)
                loadSignIn();

            return result;
        },
    });

    return <T>(method: Method, path: string, body?: unknown) => {
        // Before the write starts, not inside it: a read landing in between would overwrite the change already showing. A
        // list's first read is left alone: with nothing to show yet, cancelling it would leave the skeleton up.
        for (const key of keys)
            void client.cancelQueries({ queryKey: key, predicate: (query) => query.state.data !== undefined });

        // The cache stores results untyped; the caller names what this path answers, as with apiRequest.
        return mutateAsync({ method, path, body }) as Promise<RequestResult<T>>;
    };
}
