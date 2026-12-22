// The reader's categories for this request, each read once (React.cache). Call them inside <Suspense>: with Cache
// Components, reading headers outside one is a build error.

import 'server-only';
import { UNCATEGORIZED, type Category, type CategoryListResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getCategories, getCategory } from '@/lib/api/server';
import { UNCATEGORIZED_NAME } from './reader-categories';

// null when the API can't answer: the layout must never throw, because (app)/error.tsx doesn't cover it.
export const readCategories = cache(async (): Promise<CategoryListResponse | null> => {
    'use cache: private';

    cacheLife('reader');

    return getCategories((await headers()).get('cookie') ?? '');
});

// null when the reader has no such category; throws when the API can't say. Private, as an article's list check. `ref`
// is an id or a slug: the API takes either.
export const readCategory = cache(async (ref: string): Promise<Category | null> => {
    'use cache: private';

    cacheLife('reader');

    return getCategory((await headers()).get('cookie') ?? '', ref);
});

// The category an address names (Uncategorized is built in): only by its slug, exactly. The API finds one by its id too,
// but an id isn't its address, so that is no category here.
export async function readCategoryAt(slug: string): Promise<Pick<Category, 'id' | 'slug' | 'name' | 'color'> | null> {
    if (slug === UNCATEGORIZED)
        return { id: UNCATEGORIZED, slug, name: UNCATEGORIZED_NAME, color: null };

    const category = await readCategory(slug);

    return category?.slug === slug ? category : null;
}
