// Settings' way back: the reader page open before Settings, remembered by the shell, which stays while the pages change.

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ItemScope } from '@/features/items/items-query';
import { isSettingsPath, READER_HOME } from '@/lib/routes';
import { READER_SOURCE } from '../_lib/reader-source';
import { backTarget, type BackLists, type BackTarget } from '../_lib/settings-back';

// `listScope`: the list on screen, or the one an open article is in (null: neither).
export function useSettingsBack(pathname: string, listScope: ItemScope | null, lists: Omit<BackLists, 'articleTitle'>): BackTarget {
    const client = useQueryClient();
    const isSettings = isSettingsPath(pathname);
    // A Settings page loaded first starts at All Items.
    const [readerPath, setReaderPath] = useState(() => (isSettings ? READER_HOME : pathname));
    const [readerScope, setReaderScope] = useState<ItemScope | null>(null);

    if (!isSettings && pathname !== readerPath)
        setReaderPath(pathname);

    // That page's list by id, so Back still finds it after a rename in Settings changes its slug.
    if (!isSettings && listScope && listScope !== readerScope && JSON.stringify(listScope) !== JSON.stringify(readerScope))
        setReaderScope(listScope);

    const articleTitle = (scope: ItemScope, shortId: string) => client.getQueryData(READER_SOURCE.item(scope, shortId).queryKey)?.item.title;

    return backTarget(readerPath, { ...lists, articleTitle }, readerScope);
}
