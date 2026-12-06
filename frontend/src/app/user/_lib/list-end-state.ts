// Which end an article list shows: Load more (with how many), loading, a failed load, or the end.

import { ITEM_PAGE_SIZE } from '@frontpage/shared';

export type ListEndState = { kind: 'more'; next: number } | { kind: 'loading' } | { kind: 'failed' } | { kind: 'end' };

interface NextPageStatus {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
}

// A total behind what's shown (articles arrived since it was read) still offers a full page.
export function listEndState(q: NextPageStatus, shown: number, total: number | null): ListEndState {
    if (q.isFetchingNextPage)
        return { kind: 'loading' };

    if (q.isFetchNextPageError)
        return { kind: 'failed' };

    if (!q.hasNextPage)
        return { kind: 'end' };

    return { kind: 'more', next: total === null || total <= shown ? ITEM_PAGE_SIZE : Math.min(ITEM_PAGE_SIZE, total - shown) };
}
