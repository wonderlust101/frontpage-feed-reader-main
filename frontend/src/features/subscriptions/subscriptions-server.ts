// The reader's subscriptions for this request, read once for the shell. Call it inside <Suspense>: with Cache Components,
// reading headers outside one is a build error.

import 'server-only';
import type { SubscriptionListResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getSubscriptions } from '@/lib/api/server';

// null when the API can't answer: the layout must never throw, because (app)/error.tsx doesn't cover it. Private, as a
// feed article's list check.
export const readSubscriptions = cache(async (): Promise<SubscriptionListResponse | null> => {
    'use cache: private';

    cacheLife('reader');

    return getSubscriptions((await headers()).get('cookie') ?? '');
});
