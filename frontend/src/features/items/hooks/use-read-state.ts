'use client';

// Read and unread: one or more articles, or everything in a list (with Undo). Every change shows at once in every
// cached list and article and in the counts, then the server's answer settles the counts; a failure puts it back.

import { MAX_READ_BATCH, type FeedItemCount, type ItemListResponse, type ItemSummary, type MarkAllReadRequest, type MarkAllReadResponse, type MarkItemsReadResponse, type ReadUndo, type UndoMarkAllReadResponse } from '@frontpage/shared';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useRef } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import type { ToastMessage } from '@/components/feedback/toast-queue';
import type { Method, RequestFailure, RequestResult } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { shortName } from '@/lib/join-names';
import { reloadList } from '@/lib/query/client';
import { CATEGORIES_ONLY, ITEMS_KEY } from '@/lib/query/keys';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { itemsKey, type ItemScope } from '../items-query';
import { unreadShifts, type UnreadShift } from '../read-state';
import { markCachedItems, markCachedScope, type ReadChange } from '../read-sync';

interface ReadStateOptions {
    // The counts moved: by a guess at once, then by the server's count of each feed it changed.
    onUnreadShifted: (shifts: UnreadShift[]) => void;
    onUnreadCounted: (feeds: FeedItemCount[]) => void;
    // A change saved here, for the reader's other tabs.
    onSaved?: (change: ReadChange) => void;
}

const MARKED_GROUP = 'marked-read';

export function useReadState({ onUnreadShifted, onUnreadCounted, onSaved }: ReadStateOptions) {
    const toasts = useFeedbackActions();
    const client = useQueryClient();
    const write = useListWrite(CATEGORIES_ONLY);
    // The writes so far, chained: each waits for the one before, so two quick presses on one article end on the last.
    const queue = useRef<Promise<unknown>>(Promise.resolve());

    function send<T>(method: Method, path: string, body: unknown): Promise<RequestResult<T>> {
        const next = queue.current.then(() => write<T>(method, path, body));

        queue.current = next.catch(() => undefined);

        return next;
    }

    // Puts the articles back as they were, with their counts.
    function putBack(items: ItemSummary[], isRead: boolean) {
        markCachedItems(client, items.map((item) => item.id), !isRead);
        onUnreadShifted(unreadShifts(items.map((item) => ({ ...item, isRead })), !isRead));
    }

    // Resolves true once saved. Articles already in that state are left alone, and none at all sends nothing.
    const setRead = async (items: ItemSummary[], isRead: boolean): Promise<boolean> => {
        const changing = items.filter((item) => item.isRead !== isRead);

        if (changing.length === 0)
            return true;

        markCachedItems(client, changing.map((item) => item.id), isRead);
        onUnreadShifted(unreadShifts(changing, isRead));

        const updated = new Set<string>();
        const counts = new Map<string, FeedItemCount>();

        for (let start = 0; start < changing.length; start += MAX_READ_BATCH) {
            const batch = changing.slice(start, start + MAX_READ_BATCH);
            const { data, failure } = await send<MarkItemsReadResponse>('PUT', '/api/items/read', { itemIds: batch.map((item) => item.id), isRead });

            if (failure) {
                const asWhat = ` as ${isRead ? 'read' : 'unread'}`;

                putBack(changing.slice(start), isRead);
                showFailure("Couldn't mark", `${namesOf(changing, shortName)}${asWhat}`, failure, () => void setRead(items, isRead), `${namesOf(changing)}${asWhat}`);

                return false;
            }

            data.updated.forEach((id) => updated.add(id));
            data.counts.feeds.forEach((feed) => counts.set(feed.feedId, feed));
        }

        // An article pruned or unfollowed meanwhile is skipped, not refused: it goes back, and the lists are read again.
        const skipped = changing.filter((item) => !updated.has(item.id));

        if (skipped.length > 0) {
            putBack(skipped, isRead);
            void reloadList(client, ITEMS_KEY);
        }

        // Writes run in order, so the last one saved sets what shows, even over an earlier one put back on failure.
        markCachedItems(client, updated, isRead);
        onUnreadCounted([...counts.values()]);
        onSaved?.({ kind: 'marked', itemIds: [...updated], isRead, feeds: [...counts.values()] });

        return true;
    };

    const unmark = async (undo: ReadUndo, name: string, refocus?: () => void) => {
        // Undo pressed in the toast takes it away from under focus (already gone to the body, or still in it); Ctrl/Cmd+Z
        // pressed elsewhere leaves focus where it is.
        const active = document.activeElement;
        const isFocusLost = active === null || active === document.body || active.closest('.toast') !== null;

        toasts.withdraw(MARKED_GROUP);

        if (isFocusLost)
            refocus?.();

        const { data, failure } = await send<UndoMarkAllReadResponse>('POST', '/api/items/mark-all-read/undo', undo);

        // Which articles came back unread can't be told from the answer: the lists are read again.
        void reloadList(client, ITEMS_KEY);

        if (failure) {
            showFailure("Couldn't bring back unread", name, failure, () => void unmark(undo, name, refocus));

            return;
        }

        onUnreadCounted(data.counts.feeds);
        onSaved?.({ kind: 'reload' });
    };

    // Everything in `scope` the server had when the list was read, so articles that arrived since stay unread. Resolves
    // true once saved. `refocus`: where focus goes after Undo, which takes the toast away from under it.
    const markAllRead = async (scope: ItemScope, name: string, refocus?: () => void): Promise<boolean> => {
        const body = { ...scopeRequest(scope), ...(firstPageAsOf(scope) && { asOf: firstPageAsOf(scope) }) } satisfies MarkAllReadRequest;

        markCachedScope(client, scope);

        const { data, failure } = await send<MarkAllReadResponse>('POST', '/api/items/mark-all-read', body);

        if (failure) {
            // Which rows were unread before isn't kept: the lists are read again.
            void reloadList(client, ITEMS_KEY);
            showFailure("Couldn't mark", `${name} as read`, failure, () => void markAllRead(scope, name, refocus));

            return false;
        }

        onUnreadCounted(data.counts.feeds);
        onSaved?.({ kind: 'scope', scope, feeds: data.counts.feeds });
        toasts.show(markedToast(data.undo, name, refocus));

        return true;
    };

    function firstPageAsOf(scope: ItemScope): string | undefined {
        const lists = client.getQueriesData<InfiniteData<ItemListResponse>>({ queryKey: itemsKey(scope) });

        return lists.find(([, data]) => data?.pages[0])?.[1]?.pages[0]?.asOf;
    }

    // `what` finishes the lead's sentence: "Couldn't mark" + "Design as read".
    // `spokenWhat`: `what` with a cut name whole, for screen readers.
    function showFailure(lead: string, what: string, failure: RequestFailure, retry: () => void, spokenWhat = what) {
        const reason = failureMessage(failure, {});

        toasts.fail(failure, { lead, message: `${what}. ${reason}`, spoken: `${spokenWhat}. ${reason}`, retry });
    }

    function markedToast(undo: ReadUndo | null, name: string, refocus?: () => void): Omit<ToastMessage, 'id'> {
        return {
            tone: 'done',
            icon: 'mark-all-read',
            lead: 'Marked as read',
            message: undo ? `Everything in ${name}.` : `Everything in ${name}. This one was too big to undo.`,
            onUndo: undo ? () => void unmark(undo, name, refocus) : undefined,
            refocus,
            group: MARKED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        };
    }

    return { setRead, markAllRead };
}

function scopeRequest(scope: ItemScope): MarkAllReadRequest {
    if (scope.kind === 'all')
        return {};

    return scope.kind === 'feed' ? { feed: scope.id } : { category: scope.id };
}

// "Container queries in practice", or "3 articles". `cut`: shortName, for the toast's shown text.
function namesOf(items: ItemSummary[], cut = (title: string) => title): string {
    return items.length === 1 && items[0] ? `"${cut(items[0].title)}"` : `${items.length} articles`;
}
