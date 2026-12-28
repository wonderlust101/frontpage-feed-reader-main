// Discover's one read, from Next's public cache: the same for every reader. Await requireUser first, or Next runs it while
// building, where there is no API.

import 'server-only';
import type { DiscoverResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { guestGet } from '@/lib/api/guest';

export async function readDiscover(): Promise<DiscoverResponse> {
    'use cache';

    cacheLife('guest');

    const res = await guestGet('/api/guest/discover');

    if (!res.ok)
        throw new Error(`Discover read failed with status ${res.status}`);

    return (await res.json()) as DiscoverResponse;
}
