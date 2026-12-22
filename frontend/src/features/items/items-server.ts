// The first page of an article list for this request, read once. Call it inside <Suspense>: reading headers outside one
// is a build error with Cache Components.

import 'server-only';
import { SHORT_ID_PATTERN, type ItemListResponse, type ItemResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { getItem, getItems } from '@/lib/api/server';
import { itemListPath, itemPath } from './item-list-path';
import type { ItemScope } from './items-query';
import { parseUnreadOnly, UNREAD_ONLY_COOKIE } from './unread-only';

// The reader's "Unread" filter for this request.
export const readUnreadOnly = cache(async (): Promise<boolean> => parseUnreadOnly((await cookies()).get(UNREAD_ONLY_COOKIE)?.value));

// Plain arguments, so cache() sees the same call twice as one. null when the API can't answer.
export const readFirstPage = cache(async (kind: ItemScope['kind'], id: string | null): Promise<ItemListResponse | null> => {
    const scope = kind === 'all' || id === null ? ({ kind: 'all' } as const) : { kind, id };

    return getItems((await headers()).get('cookie') ?? '', itemListPath(scope, null, await readUnreadOnly()));
});

// One article and its neighbours in the scope, read once per request. null when it isn't the reader's. Private, so a
// <Link prefetch> to the article reads it ahead and the click reuses that read.
export const readItem = cache(async (kind: ItemScope['kind'], scopeId: string | null, shortId: string): Promise<ItemResponse | null> => {
    'use cache: private';

    // Only a short id is an article's address; anything else is no article, without asking.
    if (!SHORT_ID_PATTERN.test(shortId))
        return null;

    cacheLife('reader');

    const scope = kind === 'all' || scopeId === null ? ({ kind: 'all' } as const) : { kind, id: scopeId };

    return getItem((await headers()).get('cookie') ?? '', itemPath(scope, shortId));
});
