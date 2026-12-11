'use client';

// One signed-in reader's query cache, filled from the lists the layout already read, so nothing loads twice. The shell
// keys it on the reader's id: another account signing in, in this tab, gets a new cache rather than the last one's.

import type { CategoryListResponse, PreferencesResponse, SubscriptionListResponse } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { createQueryClient } from '@/lib/query/client';
import { CATEGORIES_KEY, PREFERENCES_KEY, SUBSCRIPTIONS_KEY } from '@/lib/query/keys';

// Each list is null when the server couldn't read it; the browser then asks for it again. Preferences may also be left out.
export interface ReaderLists {
    categories: CategoryListResponse | null;
    subscriptions: SubscriptionListResponse | null;
    preferences?: PreferencesResponse | null;
}

export function ReaderSession({ lists, children }: { lists: ReaderLists; children: ReactNode }) {
    const [client] = useState(() => {
        const created = createQueryClient();

        seedReaderCache(created, lists);

        return created;
    });

    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// A list the server couldn't read is left out: the page asks for it again as soon as it shows.
export function seedReaderCache(client: QueryClient, lists: ReaderLists): void {
    if (lists.categories)
        client.setQueryData(CATEGORIES_KEY, lists.categories);

    if (lists.subscriptions)
        client.setQueryData(SUBSCRIPTIONS_KEY, lists.subscriptions);

    if (lists.preferences)
        client.setQueryData(PREFERENCES_KEY, lists.preferences);
}
