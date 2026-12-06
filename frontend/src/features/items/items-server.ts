// The first page of an article list for this request, read once. Call it inside <Suspense>: reading headers outside one
// is a build error with Cache Components.

import 'server-only';
import type { ItemListResponse } from '@frontpage/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getItems } from '@/lib/api/server';
import { itemListPath } from './item-list-path';
import type { ItemScope } from './items-query';

// Plain arguments, so cache() sees the same call twice as one. null when the API can't answer.
export const readFirstPage = cache(async (kind: ItemScope['kind'], id: string | null): Promise<ItemListResponse | null> => {
    const scope = kind === 'all' || id === null ? ({ kind: 'all' } as const) : { kind, id };

    return getItems((await headers()).get('cookie') ?? '', itemListPath(scope, null));
});
