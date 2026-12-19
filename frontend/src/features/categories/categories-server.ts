// The reader's categories for this request, each read once (React.cache). Call them inside <Suspense>: with Cache
// Components, reading headers outside one is a build error.

import 'server-only';
import type { Category, CategoryListResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getCategories, getCategory } from '@/lib/api/server';

// null when the API can't answer: the layout must never throw, because (app)/error.tsx doesn't cover it.
export const readCategories = cache(async (): Promise<CategoryListResponse | null> => {
    'use cache: private';

    cacheLife('reader');

    return getCategories((await headers()).get('cookie') ?? '');
});

// null when the reader has no such category; throws when the API can't say. Private, as an article's list check.
export const readCategory = cache(async (id: string): Promise<Category | null> => {
    'use cache: private';

    cacheLife('reader');

    return getCategory((await headers()).get('cookie') ?? '', id);
});
