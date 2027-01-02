'use client';

// Read and unread: one or more articles, or everything in a list (with Undo). Every change shows at once in every
// cached list and article and in the counts, then the server's answer settles the counts; a failure puts it back.

import { MAX_READ_BATCH, type FeedItemCount, type ItemSummary, type MarkAllReadRequest, type MarkAllReadResponse, type MarkItemsReadResponse, type ReadUndo, type UndoMarkAllReadResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { Method, RequestFailure, RequestResult } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { inList } from '@/lib/home-name';
import { createLastSaved } from '@/lib/last-saved';
import { reloadList } from '@/lib/query/client';
import { CATEGORIES_KEY, CATEGORIES_ONLY, ITEMS_KEY, SUBSCRIPTIONS_KEY } from '@/lib/query/keys';
import { useListWrite } from '@/lib/hooks/use-list-write';
import type { ScopeIds } from '../items-query';
import { isFocusLostToToast, MARKED_GROUP, markedToast, whatWasMarked } from '../marked-toast';
import { unreadShifts, type UnreadShift } from '../read-state';
import { firstPageAsOf, markCachedItems, markCachedLooks, markCachedScope, type ReadChange } from '../read-sync';

const MESSAGES = {
    category_not_found: 'Looks like that category was deleted in another tab.',
    feed_not_found: 'Looks like a feed was removed in another tab.',
};

interface ReadStateOptions {
    // The counts moved: by a guess at once, then by the server's count of each feed it changed.
    onUnreadShifted: (shifts: UnreadShift[]) => void;
    onUnreadCounted: (feeds: FeedItemCount[]) => void;
    // A change saved here, for the reader's other tabs.
    onSaved?: (change: ReadChange) => void;
}

export function useReadState({ onUnreadShifted, onUnreadCounted, onSaved }: ReadStateOptions) {
    const toasts = useFeedbackActions();
    const client = useQueryClient();
    const write = useListWrite(CATEGORIES_ONLY);
    // The writes so far, chained: each waits for the one before, so two quick presses on one article end on the last.
    const queue = useRef<Promise<unknown>>(Promise.resolve());
    // The feeds and articles of each mark still on its way.
    const marking = useRef(new Set<{ feeds: Set<string>; items: Set<string> }>());
    // Each mark of a whole list still on its way: the articles it turned read, which a refusal puts back, and those the reader
    // has marked unread since, which its answer leaves alone.
    const listMarks = useRef(new Set<{ turnedRead: Set<string>; unreadSince: Set<string> }>());
    const [lastRead] = useState(() => createLastSaved<boolean>());
    // The marks of a whole list still on their way, by list.
    const listsMarking = useRef(new Map<string, Promise<boolean>>());

    function send<T>(method: Method, path: string, body: unknown): Promise<RequestResult<T>> {
        const next = queue.current.then(() => write<T>(method, path, body));

        queue.current = next.catch(() => undefined);

        return next;
    }

    // The server's counts, but not of a feed with a later mark on its way: they are from before it.
    function settleCounts(feeds: FeedItemCount[]) {
        onUnreadCounted(feeds.filter((feed) => ![...marking.current].some((later) => later.feeds.has(feed.feedId))));
    }

    // Whether an article was marked again since, alone or with its list: it shows that newer mark, whose answer is still to come.
    function isMarkedSince(id: string): boolean {
        return [...marking.current].some(({ items }) => items.has(id)) || [...listMarks.current].some(({ turnedRead }) => turnedRead.has(id));
    }

    // Puts the articles back as the server has them, with their counts.
    function putBack(items: ItemSummary[], isRead: boolean) {
        const saved = items.map((item) => ({ id: item.id, isRead: lastRead.refused(item.id) })).filter(({ id }) => !isMarkedSince(id));

        for (const state of [true, false])
            markCachedItems(client, saved.filter((item) => item.isRead === state).map(({ id }) => id), state);

        onUnreadShifted(unreadShifts(items.map((item) => ({ ...item, isRead })), !isRead));
    }

    // Resolves true once saved. Articles already in that state are left alone, and none at all sends nothing.
    const setRead = async (items: ItemSummary[], isRead: boolean): Promise<boolean> => {
        const changing = items.filter((item) => item.isRead !== isRead);

        if (changing.length === 0)
            return true;

        const mark = { feeds: new Set(changing.map((item) => item.feed.id)), items: new Set(changing.map((item) => item.id)) };

        // The reader's own word on them now, whatever becomes of the list's.
        for (const { turnedRead, unreadSince } of listMarks.current) {
            for (const { id } of changing) {
                turnedRead.delete(id);

                if (isRead)
                    unreadSince.delete(id);
                else
                    unreadSince.add(id);
            }
        }

        changing.forEach((item) => lastRead.begin(item.id, item.isRead));
        marking.current.add(mark);

        markCachedItems(client, changing.map((item) => item.id), isRead);
        onUnreadShifted(unreadShifts(changing, isRead));

        const updated = new Set<string>();
        const counts = new Map<string, FeedItemCount>();

        for (let start = 0; start < changing.length; start += MAX_READ_BATCH) {
            const batch = changing.slice(start, start + MAX_READ_BATCH);
            const { data, failure } = await send<MarkItemsReadResponse>('PUT', '/api/items/read', { itemIds: batch.map((item) => item.id), isRead });

            if (failure) {
                marking.current.delete(mark);
                putBack(changing.filter((item) => !updated.has(item.id)), isRead);
                showFailure(`Couldn’t mark as ${isRead ? 'read' : 'unread'}`, namesOf(changing), failure, () => void setRead(items, isRead));

                return false;
            }

            for (const { id } of batch.filter((item) => data.updated.includes(item.id))) {
                updated.add(id);
                lastRead.saved(id, isRead);
            }

            data.counts.feeds.forEach((feed) => counts.set(feed.feedId, feed));
        }

        marking.current.delete(mark);

        // An article pruned or unfollowed meanwhile is skipped, not refused: it goes back, and the lists are read again.
        const skipped = changing.filter((item) => !updated.has(item.id));

        if (skipped.length > 0) {
            putBack(skipped, isRead);
            void reloadList(client, ITEMS_KEY);
        }

        // Writes run in order, so the last one saved sets what shows, even over an earlier one put back on failure.
        markCachedItems(client, [...updated].filter((id) => !isMarkedSince(id)), isRead);
        settleCounts([...counts.values()]);
        onSaved?.({ kind: 'marked', itemIds: [...updated], isRead, feeds: [...counts.values()] });

        return true;
    };

    const unmark = async (undo: ReadUndo, name: string, refocus?: () => void) => {
        const isFocusLost = isFocusLostToToast();

        toasts.withdraw(MARKED_GROUP);

        if (isFocusLost)
            refocus?.();

        const { data, failure } = await send<UndoMarkAllReadResponse>('POST', '/api/items/mark-all-read/undo', undo);

        // Which articles came back unread can't be told from the answer: the lists are read again.
        void reloadList(client, ITEMS_KEY);

        if (failure) {
            showFailure('Couldn’t bring back unread', name, failure, () => void unmark(undo, name, refocus));

            return;
        }

        settleCounts(data.counts.feeds);
        onSaved?.({ kind: 'reload' });
    };

    // Everything in `scope` the server had when the list was read, so articles that arrived since stay unread. Resolves
    // true once saved. `refocus`: where focus goes after Undo, which takes the toast away from under it. `marking`: how many
    // the button said (null: it didn't know).
    const sendMarkAllRead = async (scope: ScopeIds, name: string, refocus?: () => void, marking?: number | null): Promise<boolean> => {
        const asOf = firstPageAsOf(client, scope);
        const body = { ...scopeRequest(scope), ...(asOf && { asOf }) } satisfies MarkAllReadRequest;

        const mark = { turnedRead: markCachedScope(client, scope, asOf), unreadSince: new Set<string>() };
        // A copy: presses take articles out of it, and a list still loading adds some.
        const turned = [...mark.turnedRead];

        turned.forEach((id) => lastRead.begin(id, false));
        listMarks.current.add(mark);

        const { data, failure } = await send<MarkAllReadResponse>('POST', '/api/items/mark-all-read', body);

        listMarks.current.delete(mark);

        if (failure) {
            // Not those that an earlier press, saved meanwhile, had marked read.
            const areRead = new Set(turned.filter((id) => lastRead.refused(id)));

            markCachedItems(client, [...mark.turnedRead].filter((id) => !areRead.has(id)), false);
            // The answer may be all that got lost, and the mark saved.
            void reloadList(client, ITEMS_KEY);
            showFailure('Couldn’t mark as read', `Everything ${inList(name)}`, failure, () => void markAllRead(scope, name, refocus, marking));

            return false;
        }

        turned.forEach((id) => lastRead.saved(id, true));
        settleCounts(data.counts.feeds);
        // Once more: a list that came meanwhile was read from before it.
        markCachedScope(client, scope, data.asOf);
        markCachedItems(client, [...mark.unreadSince].filter((id) => ![...listMarks.current].some(({ turnedRead }) => turnedRead.has(id))), false);
        markCachedLooks(client, scope, data.asOf);
        onSaved?.({ kind: 'scope', scope, feeds: data.counts.feeds, asOf: data.asOf });

        const { undo } = data;
        const left = data.counts.feeds.reduce((sum, feed) => sum + feed.unread, 0);

        toasts.show(markedToast(whatWasMarked(name, left, marking), undo && (() => void unmark(undo, name, refocus)), refocus));

        return true;
    };

    // A second press before the first is answered is the same mark: sent again, it would change nothing, and its empty Undo
    // would take the place of the one that brings the articles back.
    const markAllRead: typeof sendMarkAllRead = (scope, ...rest) => {
        const list = JSON.stringify(scopeRequest(scope));
        const underWay = listsMarking.current.get(list);

        if (underWay)
            return underWay;

        const mark = sendMarkAllRead(scope, ...rest).finally(() => listsMarking.current.delete(list));

        listsMarking.current.set(list, mark);

        return mark;
    };

    function showFailure(lead: string, name: string, failure: RequestFailure, retry: () => void) {
        // The list is gone, and the sidebar still has it.
        if (failure.status === 404) {
            void reloadList(client, CATEGORIES_KEY);
            void reloadList(client, SUBSCRIPTIONS_KEY);
        }

        toasts.fail(failure, { lead, name, reason: failureMessage(failure, MESSAGES), retry });
    }

    return { setRead, markAllRead };
}

function scopeRequest(scope: ScopeIds): MarkAllReadRequest {
    if (scope.kind === 'all')
        return {};

    return scope.kind === 'feed' ? { feed: scope.id } : { category: scope.id };
}

// Container queries in practice, or 3 articles.
function namesOf(items: ItemSummary[]): string {
    return items.length === 1 && items[0] ? items[0].title : `${items.length} articles`;
}
