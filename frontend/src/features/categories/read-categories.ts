// The reader's categories for this request, read once and shared by the layout, the category page and its metadata.
// Call it inside <Suspense>: with Cache Components, reading headers outside one is a build error.

import 'server-only';
import type { CategoryListResponse } from '@frontpage/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getCategories } from '@/lib/api';

// null when the API can't answer: the layout must never throw, because user/error.tsx doesn't cover it.
export const readCategories = cache(async (): Promise<CategoryListResponse | null> => getCategories((await headers()).get('cookie') ?? ''));
