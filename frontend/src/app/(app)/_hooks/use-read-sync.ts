'use client';

// The reader's tabs tell each other about read changes, so a list or count in another tab changes without a reload.
// One channel per reader, so another account in this browser never hears them; a tab never hears its own.

import type { FeedItemCount } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';
import { isReadChange, markCachedItems, markCachedLooks, markCachedScope, type ReadChange } from '@/features/items/read-sync';
import { reloadList } from '@/lib/query/client';
import { CATEGORIES_KEY, ITEMS_KEY } from '@/lib/query/keys';

// `readerKey` is undefined where there's no reader to share with (tests); then changes stay in this tab.
export function useReadSync(readerKey: string | undefined, countUnread: (feeds: FeedItemCount[]) => void): (change: ReadChange) => void {
    const client = useQueryClient();
    const channel = useRef<BroadcastChannel | null>(null);
    // An event, so the channel stays open across renders: reopening it could drop a message on its way.
    const hear = useEffectEvent((change: unknown) => {
        if (!isReadChange(change))
            return;

        if (change.kind === 'reload') {
            void reloadList(client, ITEMS_KEY);
            void reloadList(client, CATEGORIES_KEY);

            return;
        }

        if (change.kind === 'marked') {
            markCachedItems(client, change.itemIds, change.isRead);
        } else {
            markCachedScope(client, change.scope, change.asOf);

            if (change.asOf)
                markCachedLooks(client, change.scope, change.asOf);
        }

        countUnread(change.feeds);
    });

    useEffect(() => {
        if (!readerKey || typeof BroadcastChannel === 'undefined')
            return;

        const opened = new BroadcastChannel(`frontpage-read:${readerKey}`);

        opened.onmessage = (event: MessageEvent<unknown>) => hear(event.data);
        channel.current = opened;

        return () => {
            opened.close();
            channel.current = null;
        };
    }, [readerKey]);

    return (change) => channel.current?.postMessage(change);
}
