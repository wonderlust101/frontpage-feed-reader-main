// What the list on screen is missing, and the two things a reader can do about it: show them, or not be told again until the
// list is next read. Looked for once each time the reader's articles grow in number; the list itself is left alone.

import type { ItemListResponse } from '@frontpage/shared';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { categoriesQuery } from '@/features/categories/categories-query';
import { unreadFor } from '@/features/items/item-counts';
import { itemsKey, itemsQuery, newItemsQuery, type ItemScope } from '@/features/items/items-query';
import { newArticles, newArticlesSpoken, withNewArticles, type NewArticles } from '@/features/items/new-articles';
import type { ListData } from '@/features/items/read-state';
import { STALE_MS } from '@/lib/query/client';

interface NewArticlesControl {
    // null: nothing to show.
    news: NewArticles | null;
    show: () => void;
    dismiss: () => void;
}

export function useNewArticles(scope: ItemScope, unreadOnly: boolean, titleRef: RefObject<HTMLHeadingElement | null>): NewArticlesControl {
    const client = useQueryClient();
    const { announce } = useFeedbackActions();
    const { data: list, isRefetching } = useInfiniteQuery({ ...itemsQuery(scope, null, unreadOnly), enabled: false, select: (data) => data });
    const { data: categories } = useQuery(categoriesQuery);
    const asOf = list?.pages[0]?.asOf;
    // Every article the reader has, read or not: it grows even when as many were read elsewhere, as the unread count doesn't.
    const itemTotal = categories?.itemTotal ?? 0;
    // The total the list on screen goes with. null: not known, so any look may find something. It came from the cache, and the
    // total may have grown since it was read; or the total fell (a feed left elsewhere), which hides what arrived meanwhile.
    const [base, setBase] = useState<{ asOf?: string; total: number | null }>(() => ({ asOf, total: isOld(asOf) ? null : itemTotal }));
    // The reading of the list it was dismissed on, so a newer one ends it.
    const [dismissedOn, setDismissedOn] = useState<string>();

    if (base.asOf !== asOf)
        setBase({ asOf, total: itemTotal });
    else if (base.total !== null && itemTotal < base.total)
        setBase({ asOf, total: null });

    const isDismissed = asOf !== undefined && dismissedOn === asOf;
    const hasUnread = categories !== undefined && unreadFor(scope, categories) > 0;
    const mayBeBehind = hasUnread && (base.total === null || itemTotal > base.total);
    const { data: latest } = useQuery({ ...newItemsQuery(scope, unreadOnly, itemTotal), enabled: mayBeBehind && !isDismissed });
    // The last look that worked stays while the next is on its way, or if it fails: the count goes from one to the other.
    const [look, setLook] = useState<ItemListResponse>();

    if (latest && latest !== look)
        setLook(latest);

    // Not while the list is being read again itself, as when a link opened it: it is about to have them.
    const news = list && look && hasUnread && !isRefetching && !isDismissed ? newArticles(list, look) : null;
    const count = news?.count ?? 0;
    const lastCount = useRef(0);

    const sayMore = useEffectEvent(() => {
        if (news && count > lastCount.current)
            announce(`${newArticlesSpoken(news)}.`);

        lastCount.current = count;
    });

    useEffect(() => sayMore(), [count]);

    function show() {
        if (!news || !look)
            return;

        // A page on its way for the old list (Load more) would put that list back as it lands.
        void client.cancelQueries({ queryKey: itemsKey(scope, unreadOnly), exact: true });
        client.setQueryData<ListData>(itemsKey(scope, unreadOnly), (data) => data && withNewArticles(data, look), { updatedAt: Date.parse(look.asOf) });
        window.scrollTo({ top: 0 });
        titleRef.current?.focus({ preventScroll: true });
        announce(`${newArticlesSpoken(news)} loaded.`);
    }

    function dismiss() {
        setDismissedOn(asOf);
        titleRef.current?.focus({ preventScroll: true });
        announce('Dismissed.');
    }

    return { news, show, dismiss };
}

function isOld(asOf: string | undefined): boolean {
    return asOf !== undefined && Date.now() - Date.parse(asOf) > STALE_MS;
}
