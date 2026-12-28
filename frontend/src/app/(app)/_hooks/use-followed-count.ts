'use client';

// How many of these feeds the reader follows, a press on its way included.

import { useQuery } from '@tanstack/react-query';
import { useFollows } from '../_lib/follow-store';
import { READER_SOURCE } from '../_lib/reader-source';

export function useFollowedCount(feedIds: readonly string[]): number {
    const client = useFollows((state) => state.client);
    const { data: followed = [] } = useQuery({
        ...READER_SOURCE.subscriptions,
        select: (list) => list.subscriptions.map((entry) => entry.feedId).filter((id) => feedIds.includes(id)),
    }, client);

    return useFollows((state) => feedIds.filter((id) => state.wishes[id] ?? followed.includes(id)).length);
}
