'use client';

// A page's layout from the reader's cached lists, so the server render, the first paint and a change from the sidebar,
// the menu or another tab all read one source. List until a list the server couldn't read arrives.

import { useQuery } from '@tanstack/react-query';
import { use } from 'react';
import type { ItemScope } from '@/features/items/items-query';
import { layoutSources, pageName, resolveLayout, StartLayoutContext, type ResolvedLayout } from '../_lib/resolve-layout';
import { useLibrarySource } from '../_lib/library-source';

export function usePageLayout(scope: ItemScope): ResolvedLayout & { pageName: string } {
    const source = useLibrarySource();
    const { data: categories } = useQuery(source.categories);
    const { data: subscriptions } = useQuery(source.subscriptions);
    const { data: preferences } = useQuery(source.preferences);

    const sources = layoutSources({ categories, subscriptions, preferences }, use(StartLayoutContext));
    const resolved = resolveLayout(scope, sources);
    const isMissingList = !categories || !subscriptions || !preferences;

    // A list the server couldn't read is still loading: List, not a guess from the lists that did arrive.
    return { ...resolved, layout: isMissingList ? 'list' : resolved.layout, pageName: pageName(scope, sources) };
}
