'use client';

// Whether the reader follows any of these feeds, a press on its way included.

import { useQuery } from '@tanstack/react-query';
import { useFollows } from '../_lib/follow-store';
import { READER_SOURCE } from '../_lib/reader-source';

export function useFollowsAny(feedIds: readonly string[]): boolean {
    const client = useFollows((state) => state.client);
    const { data: followed = [] } = useQuery({
        ...READER_SOURCE.subscriptions,
        select: (list) => list.subscriptions.map((entry) => entry.feedId).filter((id) => feedIds.includes(id)),
    }, client);

    return useFollows((state) => feedIds.some((id) => state.wishes[id] ?? followed.includes(id)));
}
