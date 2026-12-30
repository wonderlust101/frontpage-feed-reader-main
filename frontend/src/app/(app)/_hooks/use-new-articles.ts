// What the list on screen is missing, and the two things a reader can do about it: show them, or not be told again until the
// list is next read. Looked for once each time the reader's articles grow in number; the list itself is left alone.

import { hashKey, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, type RefObject } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { categoriesQuery } from '@/features/categories/categories-query';
import { unreadFor } from '@/features/items/item-counts';
import { itemsKey, itemsQuery, newItemsQuery, type ItemScope } from '@/features/items/items-query';
import { newArticleIds, newArticles, newArticlesShown, newArticlesSpoken, shownIds, waitingArticles, withNewArticles, type NewArticles } from '@/features/items/new-articles';
import type { ListData } from '@/features/items/read-state';
import { STALE_MS } from '@/lib/query/client';
import { useReaderNav, useReaderNavStore } from '../_lib/reader-nav-store';

interface NewArticlesControl {
    // null: nothing to show.
    news: NewArticles | null;
    // It was up before the reader left the list for an article.
    isBack: boolean;
    show: () => void;
    dismiss: () => void;
}

export function useNewArticles(scope: ItemScope, unreadOnly: boolean, titleRef: RefObject<HTMLHeadingElement | null>): NewArticlesControl {
    const client = useQueryClient();
    const readerNav = useReaderNavStore();
    const { announce } = useFeedbackActions();
    const { key, list, asOf, note, itemTotal, hasUnread, isBehind, isRefetching, latest, look, news: found } = useListNews(scope, unreadOnly);
    const news = note?.isDismissed ? null : found;
    const count = news?.count ?? 0;

    useQuery({ ...newItemsQuery(scope, unreadOnly, itemTotal ?? 0), enabled: hasUnread && isBehind && !note?.isDismissed });

    // One step at a time: each leaves the note as the next expects it.
    const keepNote = useEffectEvent(() => {
        const { setListNews } = readerNav.getState();

        if (asOf === undefined || itemTotal === undefined)
            return;

        if (!note)
            // Out of the cache, the list may be from before the total last grew.
            setListNews(key, { asOf, total: isOld(asOf) ? null : itemTotal, lookTotal: null, isDismissed: false, told: 0, newIds: [] });
        else if (note.total !== null && itemTotal < note.total)
            // Fewer (a feed left elsewhere): that hides what arrived meanwhile.
            setListNews(key, { ...note, total: null });
        else if (latest && note.lookTotal !== itemTotal)
            setListNews(key, { ...note, lookTotal: itemTotal });
        else if (look && !isRefetching && count !== note.told) {
            // Down to none too (all read elsewhere), so that the next ones are told, and come in, as the first were.
            if (news && count > note.told)
                announce(`${newArticlesSpoken(news)}.`);

            setListNews(key, { ...note, told: count });
        }
    });

    useEffect(() => keepNote(), [key, asOf, itemTotal, note, latest, count, isRefetching]);

    function show() {
        const lookAsOf = look?.pages[0]?.asOf;

        if (!news || !list || !look || lookAsOf === undefined)
            return;

        const queryKey = itemsKey(scope, unreadOnly);
        const newIds = newArticleIds(list, look);

        // A page on its way for the old list (Load more) would put that list back as it lands.
        void client.cancelQueries({ queryKey, exact: true });

        const shown = client.setQueryData<ListData>(queryKey, (data) => data && withNewArticles(data, look), { updatedAt: Date.parse(lookAsOf) });
        const loaded = shownIds(shown ?? list);

        readerNav.getState().setListNews(key, {
            asOf: lookAsOf,
            total: latest ? (itemTotal ?? null) : (note?.lookTotal ?? null),
            lookTotal: null,
            isDismissed: false,
            told: 0,
            newIds: [...newIds, ...(note?.newIds ?? [])],
        });
        window.scrollTo({ top: 0 });
        titleRef.current?.focus({ preventScroll: true });
        announce(newArticlesShown(news, newIds.filter((id) => !loaded.has(id)).length));
    }

    function dismiss() {
        if (note)
            readerNav.getState().setListNews(key, { ...note, isDismissed: true });

        titleRef.current?.focus({ preventScroll: true });
        announce('Dismissed until you open this list again.');
    }

    return { news, isBack: (note?.told ?? 0) > 0, show, dismiss };
}

// How many unread articles of a list it doesn't have yet: marking it read leaves them unread. null: some, how many isn't known.
export function useWaitingArticles(scope: ItemScope, unreadOnly: boolean): number | null {
    const { list, note, isBehind, hasFailed, latest, look, news } = useListNews(scope, unreadOnly);

    // Dismissed, nothing looks for the ones that came later; and a look can fail.
    if (isBehind && !latest && (note?.isDismissed || hasFailed))
        return null;

    return news && list && look ? waitingArticles(list, look) : 0;
}

// What is known of the articles a list is missing, asking for nothing.
function useListNews(scope: ItemScope, unreadOnly: boolean) {
    const key = hashKey(itemsKey(scope, unreadOnly));
    const { data: list, isRefetching } = useInfiniteQuery({ ...itemsQuery(scope, null, unreadOnly), enabled: false, select: (data) => data });
    const { data: categories } = useQuery(categoriesQuery);
    const kept = useReaderNav((state) => state.listNews[key]);
    const asOf = list?.pages[0]?.asOf;
    const note = kept?.asOf === asOf ? kept : undefined;
    // Every article the reader has, read or not: it grows even when as many were read elsewhere, as the unread count doesn't.
    const itemTotal = categories?.itemTotal;
    const hasUnread = categories !== undefined && unreadFor(scope, categories) > 0;
    const isBehind = note !== undefined && itemTotal !== undefined && (note.total === null || itemTotal > note.total);
    const { data: latest, isError: hasFailed } = useQuery({ ...newItemsQuery(scope, unreadOnly, itemTotal ?? 0), enabled: false });
    // The last look that worked stays while the next is on its way, or if it fails: the count goes from one to the other.
    const { data: last } = useQuery({ ...newItemsQuery(scope, unreadOnly, note?.lookTotal ?? itemTotal ?? 0), enabled: false });
    const look = latest ?? last;
    // Not while the list is being read again itself, as when a link opened it: it is about to have them.
    const news = list && look && hasUnread && !isRefetching ? newArticles(list, look) : null;

    return { key, list, asOf, note, itemTotal, hasUnread, isBehind, isRefetching, hasFailed, latest, look, news };
}

function isOld(asOf: string): boolean {
    return Date.now() - Date.parse(asOf) > STALE_MS;
}
