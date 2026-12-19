// The reader's preferences for this request, read once for the shell. Call it inside <Suspense>: with Cache Components,
// reading headers outside one is a build error.

import 'server-only';
import type { PreferencesResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getPreferences } from '@/lib/api/server';

// null when the API can't answer: the layout must never throw, because (app)/error.tsx doesn't cover it.
export const readPreferences = cache(async (): Promise<PreferencesResponse | null> => {
    'use cache: private';

    cacheLife('reader');

    return getPreferences((await headers()).get('cookie') ?? '');
});
