// When the open page's category or feed gets a new slug (renamed in the sidebar, the page or Settings), the address
// follows, so a refresh still finds the page. Only a change is followed: the cache's first slug may trail another tab.

import { useQuery } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import type { ScopeIds } from '@/features/items/items-query';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { useLibrarySource } from '../_lib/library-source';
import { useCategory } from './use-reader-list';

export function useCanonicalAddress(scope: ScopeIds, shortId: string | null): void {
    const source = useLibrarySource();
    const router = useRouter();
    const pathname = usePathname();
    const { data: subscriptions } = useQuery(source.subscriptions);
    const category = useCategory(scope.kind === 'category' ? scope.id : undefined);
    const slug = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id)?.slug : category?.slug;
    const seen = useRef(slug);

    useEffect(() => {
        const was = seen.current;

        seen.current = slug ?? was;

        if (scope.kind === 'all' || slug === undefined || was === undefined || slug === was)
            return;

        const list = { kind: scope.kind, slug };
        const href = shortId === null ? readerListHref(list) : readerArticleHref(list, shortId);

        if (href !== pathname)
            router.replace(href);
    }, [slug, scope.kind, shortId, pathname, router]);
}
