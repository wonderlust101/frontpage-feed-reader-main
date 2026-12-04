// The reader's subscriptions for this request, read once for the shell. Call it inside <Suspense>: with Cache Components,
// reading headers outside one is a build error.

import 'server-only';
import type { SubscriptionListResponse } from '@frontpage/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getSubscriptions } from '@/lib/api/server';

// null when the API can't answer: the layout must never throw, because user/error.tsx doesn't cover it.
export const readSubscriptions = cache(async (): Promise<SubscriptionListResponse | null> => getSubscriptions((await headers()).get('cookie') ?? ''));
