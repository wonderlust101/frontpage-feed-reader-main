// The reader's categories for this request, each read once: the list for the shell, and one category (no counts, a cheap
// read) for its page and the page's title. Call them inside <Suspense>: with Cache Components, reading headers outside
// one is a build error.

import 'server-only';
import type { Category, CategoryListResponse } from '@frontpage/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getCategories, getCategory } from '@/lib/api/server';

// null when the API can't answer: the layout must never throw, because user/error.tsx doesn't cover it.
export const readCategories = cache(async (): Promise<CategoryListResponse | null> => getCategories((await headers()).get('cookie') ?? ''));

// null when the reader has no such category; throws when the API can't say.
export const readCategory = cache(async (id: string): Promise<Category | null> => getCategory((await headers()).get('cookie') ?? '', id));
