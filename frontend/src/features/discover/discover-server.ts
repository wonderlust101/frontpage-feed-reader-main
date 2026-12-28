// Discover's one read, from Next's public cache: the same for every reader. Await requireUser first, or Next runs it while
// building, where there is no API.

import 'server-only';
import type { DiscoverResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { guestGet } from '@/lib/api/guest';

export async function readDiscover(): Promise<DiscoverResponse & { readAt: number }> {
    'use cache';

    cacheLife('guest');

    const res = await guestGet('/api/guest/discover');

    if (!res.ok)
        throw new Error(`Discover read failed with status ${res.status}`);

    // The time belongs to the kept answer: a page that asked for it itself would lose the copy Next keeps.
    return { ...((await res.json()) as DiscoverResponse), readAt: Date.now() };
}
