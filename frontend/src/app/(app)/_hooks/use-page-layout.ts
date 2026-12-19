'use client';

// A page's layout from the reader's cached lists, so the server render, the first paint and a change from the sidebar,
// the menu or another tab all read one source. List until a list the server couldn't read arrives.

import { useQuery } from '@tanstack/react-query';
import { categoriesQuery } from '@/features/categories/categories-query';
import type { ItemScope } from '@/features/items/items-query';
import { preferencesQuery } from '@/features/preferences/preferences-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { layoutSources, pageName, resolveLayout, type ResolvedLayout } from '../_lib/resolve-layout';

export function usePageLayout(scope: ItemScope): ResolvedLayout & { pageName: string } {
    const { data: categories } = useQuery(categoriesQuery);
    const { data: subscriptions } = useQuery(subscriptionsQuery);
    const { data: preferences } = useQuery(preferencesQuery);

    const sources = layoutSources({ categories, subscriptions, preferences });
    const resolved = resolveLayout(scope, sources);
    const isMissingList = !categories || !subscriptions || !preferences;

    // A list the server couldn't read is still loading: List, not a guess from the lists that did arrive.
    return { ...resolved, layout: isMissingList ? 'list' : resolved.layout, pageName: pageName(scope, sources) };
}
