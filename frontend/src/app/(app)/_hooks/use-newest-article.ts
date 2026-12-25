// When a list's newest article came out, read from its loaded first page without ever fetching: undefined until the list
// has loaded, null when it is empty.

import { useInfiniteQuery } from '@tanstack/react-query';
import type { ItemScope } from '@/features/items/items-query';
import { useLibrarySource } from '../_lib/library-source';

export function useNewestArticle(scope: ItemScope): string | null | undefined {
    const source = useLibrarySource();
    // The list's own options stay (a bare key would replace them for every reader of this cache entry); only `select` differs.
    const { data } = useInfiniteQuery({
        ...source.items(scope, null),
        enabled: false,
        select: (list) => list.pages[0]?.items[0]?.sortAt ?? null,
    });

    return data;
}
