// Which of the lists every page leans on didn't load (still true while they are read again).

import { useQuery } from '@tanstack/react-query';
import { useLibrarySource } from '../_lib/library-source';

export function useMissingLists(): { categories: boolean; feeds: boolean } {
    const source = useLibrarySource();
    const categories = useQuery(source.categories);
    const feeds = useQuery(source.subscriptions);

    return {
        categories: categories.data === undefined && categories.errorUpdatedAt > 0,
        feeds: feeds.data === undefined && feeds.errorUpdatedAt > 0,
    };
}
