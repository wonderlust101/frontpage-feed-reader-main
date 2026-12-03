'use client';

// A signed-in reader's subscriptions, read from the query cache. Moves and unsubscribes show at once and roll back if the
// server refuses; both offer Undo. Rename waits for the server. A 404 means a feed went in another tab, so the list is
// read again rather than patched.

import {
    MAX_CUSTOM_TITLE_LENGTH,
    isReadableName,
    type MoveSubscriptionsRequest,
    type RemoveSubscriptionsRequest,
    type RemoveSubscriptionsResponse,
    type RestoreSubscriptionsResponse,
    type Subscription,
    type SubscriptionListResponse,
    type SubscriptionResponse,
    type SubscriptionUndo,
    type UpdateSubscriptionRequest,
} from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import type { ToastMessage } from '@/components/app-shell/toast-queue';
import { isFocusInToast, type ToastQueueApi } from '@/components/app-shell/use-toast-queue';
import { UNDO_WINDOW_MS } from '@/components/ui/toast';
import type { RequestFailure } from '@/lib/api-request';
import { joinNames } from '@/lib/join-names';
import { reloadList } from '@/lib/query-client';
import { SUBSCRIPTIONS_KEY } from '@/lib/query-keys';
import { useListWrite } from '@/lib/use-list-write';
import { focusLibraryRow } from '../focus-library-row';
import { feedKey } from '../library-view';
import { readerSubscriptionsReducer, type ReaderSubscriptionsAction, type ReaderSubscriptionsState } from '../reader-subscriptions';
import { subscriptionsQuery } from '../subscriptions-query';
import { subscriptionErrorMessage } from '../subscription-errors';

type ReaderSubscriptionsOptions = {
    toasts: ToastQueueApi;
    // A category's name for toasts ("Moved to Design"); null is Uncategorized.
    categoryName: (categoryId: string | null) => string;
    // Unread counts per category changed (feeds moved, left or came back).
    onCountsChanged?: () => void;
    // Reads out what an Undo did, since it closes the toast that said what happened.
    announce?: (message: string) => void;
};

// `undo` is null when too many feeds or read marks went to list them; those feeds can't come back.
type Unsubscribed = { subscriptions: Subscription[]; undo: SubscriptionUndo | null };

// Until the list is read: the server couldn't, so the browser is asking (loading), or that failed too (error).
const LOADING: ReaderSubscriptionsState = { status: 'loading', subscriptions: [] };

const LOAD_FAILED: ReaderSubscriptionsState = { ...LOADING, status: 'error' };

const MOVED_GROUP = 'feeds-moved';

// The unsubscribe toast's story: unsubscribes made while it shows (or waits behind an error) join it.
const UNSUBSCRIBED_GROUP = 'feeds-unsubscribed';

export function useReaderSubscriptions(options: ReaderSubscriptionsOptions) {
    const { toasts, categoryName, onCountsChanged, announce } = options;
    const client = useQueryClient();
    const { data, isError } = useQuery({ ...subscriptionsQuery, select: asReady });
    const state = data ?? (isError ? LOAD_FAILED : LOADING);
    const write = useListWrite([SUBSCRIPTIONS_KEY]);
    // The feeds in the unsubscribe toast, while it shows or waits.
    const unsubscribedRef = useRef<Unsubscribed[]>([]);

    // A change shows at once, in every view of the list.
    function dispatch(action: ReaderSubscriptionsAction) {
        client.setQueryData(subscriptionsQuery.queryKey, (list) => list && readerSubscriptionsReducer(list, action));
    }

    function send<T = void>(method: 'POST' | 'PUT' | 'PATCH', path: string, body: unknown) {
        return write<T>(method, `/api/subscriptions${path}`, body);
    }

    function reload() {
        return reloadList(client, SUBSCRIPTIONS_KEY);
    }

    // A 401 has already sent the reader to sign in, so it shows nothing; a 404 reloads the list first, since it means the
    // list was out of date. Only a failure that retrying can fix offers Try again.
    function showFailure(lead: string, message: string, failure: RequestFailure, retry: () => void) {
        if (failure.status === 401)
            return;

        if (failure.status === 404)
            void reload();

        const reason = failure.retryable && !failure.offline ? '' : ` ${subscriptionErrorMessage(failure)}`;

        toasts.show({
            tone: 'error',
            lead,
            message: `${message}${reason}`,
            onRetry: failure.retryable
                ? () => {
                        toasts.close();
                        retry();
                    }
                : undefined,
            refocus: focusMain,
        });
    }

    // `focusRows`: where focus goes when Undo or Dismiss is used from the toast. Settings' rows by default; the sidebar
    // passes its own (a feed's row there is keyed by its page, not its subscription).
    async function move(subscriptions: Subscription[], categoryId: string | null, focusRows: (feeds: Subscription[]) => void = focusFeedRows) {
        const moving = subscriptions.filter((subscription) => subscription.categoryId !== categoryId);

        if (moving.length === 0)
            return;

        const ok = await moveTo(moving, categoryId);

        if (!ok)
            return;

        toasts.show({
            tone: 'done',
            icon: 'categories',
            // Desk language: a feed is filed under a category.
            lead: 'Filed',
            message: `${feedNames(moving)} under ${categoryName(categoryId)}.`,
            onUndo: () => void moveBack(moving, categoryId, focusRows),
            // Dismiss: where the feeds are now.
            refocus: () => focusRows(moving.map((subscription) => ({ ...subscription, categoryId }))),
            group: MOVED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        });
    }

    // Resolves to whether the move was saved. Each subscription's `categoryId` is where it is now, for the rollback.
    async function moveTo(subscriptions: Subscription[], categoryId: string | null): Promise<boolean> {
        const previous = subscriptions.map(({ id, categoryId: from }) => ({ id, categoryId: from }));

        dispatch({ type: 'moved', ids: previous.map((entry) => entry.id), categoryId });

        const { failure } = await send('PUT', '/category', { ids: previous.map((entry) => entry.id), categoryId } satisfies MoveSubscriptionsRequest);

        if (!failure) {
            onCountsChanged?.();

            return true;
        }

        dispatch({ type: 'moveFailed', attempted: categoryId, previous });
        showFailure("Couldn't move", `${feedNames(subscriptions)}. ${subscriptions.length > 1 ? 'They stay' : 'It stays'} where ${subscriptions.length > 1 ? 'they were' : 'it was'}.`, failure, () => void moveTo(subscriptions, categoryId));

        return false;
    }

    // Each feed goes back to the category it came from (one request per category), from `movedTo`, where they are now.
    // Undo removes the toast, and the move removes the feeds' rows where they were; when focus was on either (it is on
    // nothing now), it goes to the feeds moved back. Ctrl/⌘+Z pressed anywhere else leaves it there.
    async function moveBack(subscriptions: Subscription[], movedTo: string | null, focusRows: (feeds: Subscription[]) => void) {
        toasts.withdraw(MOVED_GROUP);

        const byCategory = Map.groupBy(subscriptions, (subscription) => subscription.categoryId);

        await Promise.all([...byCategory].map(([cameFrom, group]) => moveTo(group.map((feed) => ({ ...feed, categoryId: movedTo })), cameFrom)));
        announce?.(`Moved back: ${feedNames(subscriptions)}.`);

        if (isFocusInToast())
            focusRows(subscriptions);
    }

    function focusFeedRows(feeds: Subscription[]) {
        focusLibraryRow(...feeds.map((subscription) => feedKey(subscription.id)));
    }

    // One request unsubscribes them all, or none; resolves to whether it did. The caller confirms first.
    async function unsubscribe(subscriptions: Subscription[]): Promise<boolean> {
        dispatch({ type: 'removed', ids: subscriptions.map((subscription) => subscription.id) });

        const { data, failure } = await send<RemoveSubscriptionsResponse>('POST', '/delete', { ids: subscriptions.map((subscription) => subscription.id) } satisfies RemoveSubscriptionsRequest);

        if (failure) {
            if (failure.status !== 404)
                dispatch({ type: 'restored', subscriptions });

            showFailure("Couldn't unsubscribe", `from ${feedNames(subscriptions)}.`, failure, () => void unsubscribe(subscriptions));

            return false;
        }

        onCountsChanged?.();

        // Joins an unsubscribe toast still showing (or waiting behind an error), so a second unsubscribe doesn't take the
        // first one's Undo away. A new toast restarts the time to undo.
        unsubscribedRef.current = [...(toasts.has(UNSUBSCRIBED_GROUP) ? unsubscribedRef.current : []), { subscriptions, undo: data.undo }];
        toasts.show(unsubscribedToast(unsubscribedRef.current));

        return true;
    }

    function unsubscribedToast(entries: Unsubscribed[]): Omit<ToastMessage, 'id'> {
        const restorable = entries.filter((entry): entry is Unsubscribed & { undo: SubscriptionUndo } => entry.undo !== null);
        const lost = entries.filter((entry) => entry.undo === null).flatMap((entry) => entry.subscriptions);
        const lostLine = lost.length > 0 ? ` Undo can't bring back ${feedNames(lost)}.` : '';

        return {
            tone: 'done',
            icon: 'delete',
            lead: 'Unsubscribed',
            message: `from ${feedNames(entries.flatMap((entry) => entry.subscriptions))}.${lostLine}`,
            onUndo: restorable.length > 0 ? () => void restore(restorable) : undefined,
            refocus: focusMain,
            group: UNSUBSCRIBED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        };
    }

    // One request per unsubscribe, since two undos together could pass the server's size limit. Feeds that can't come
    // back are named in one error toast.
    async function restore(entries: (Unsubscribed & { undo: SubscriptionUndo })[]) {
        const shouldFocus = isFocusInToast();

        toasts.withdraw(UNSUBSCRIBED_GROUP);
        unsubscribedRef.current = [];

        const results = await Promise.all(entries.map((entry) => send<RestoreSubscriptionsResponse>('POST', '/restore', entry.undo)));
        const failed: (Unsubscribed & { undo: SubscriptionUndo })[] = [];
        let firstFailure: RequestFailure | null = null;

        for (const [index, result] of results.entries()) {
            const entry = entries[index];

            if (!entry)
                continue;

            if (result.data)
                dispatch({ type: 'restored', subscriptions: result.data.subscriptions });

            const refused = new Set(result.data?.failed.map((refusal) => refusal.id));
            const notBack = result.failure ? entry.subscriptions : entry.subscriptions.filter((subscription) => refused.has(subscription.id));

            if (notBack.length > 0) {
                failed.push({ ...entry, subscriptions: notBack });
                firstFailure ??= result.failure ?? { status: 409, code: result.data?.failed[0]?.code, retryable: false };
            }
        }

        onCountsChanged?.();

        if (firstFailure) {
            showFailure("Couldn't restore", `${feedNames(failed.flatMap((entry) => entry.subscriptions))}.`, firstFailure, () => void restore(failed));

            return;
        }

        // Undo removed the toast under the reader's focus: it goes to the feeds that came back.
        if (shouldFocus)
            focusLibraryRow(...entries.flatMap((entry) => entry.subscriptions.map((subscription) => feedKey(subscription.id))));
    }

    // Why a title can't be saved, known without asking the server; the field keeps it with the reason.
    function checkTitle(subscription: Subscription, title: string): string | undefined {
        const customTitle = customTitleOf(subscription, title);

        if (customTitle && (customTitle.length > MAX_CUSTOM_TITLE_LENGTH || !isReadableName(customTitle)))
            return subscriptionErrorMessage({ status: 400, code: 'bad_request', retryable: false });

        return undefined;
    }

    // Shows the new title at once (call checkTitle first); empty, or the feed's own, clears the custom one. Resolves to
    // why the server refused it, with the old title back by then, or nothing when it was saved.
    async function rename(subscription: Subscription, title: string): Promise<string | undefined> {
        const customTitle = customTitleOf(subscription, title);
        const attempted = customTitle ?? subscription.feedTitle;

        dispatch({ type: 'retitled', id: subscription.id, customTitle, title: attempted });

        const { data, failure } = await send<SubscriptionResponse>('PATCH', `/${subscription.id}`, { customTitle } satisfies UpdateSubscriptionRequest);

        if (failure) {
            dispatch({ type: 'retitleSettled', id: subscription.id, attempted, customTitle: subscription.customTitle, title: subscription.title });

            if (failure.status === 404)
                void reload();

            toasts.clearError();

            // A newer rename has taken this one's place: it is the one the reader is waiting on, so this refusal is moot.
            const showing = client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.find((entry) => entry.id === subscription.id);
            const isBack = showing?.title === subscription.title;

            return isBack ? subscriptionErrorMessage(failure) : undefined;
        }

        dispatch({ type: 'retitleSettled', id: subscription.id, attempted, customTitle: data.subscription.customTitle, title: data.subscription.title });

        return undefined;
    }

    return {
        state,
        move,
        unsubscribe,
        checkTitle,
        rename,
        reload,
        uncategorize: (categoryIds: string[]) => dispatch({ type: 'uncategorized', categoryIds }),
        placePins: (placements: { id: string; pinPosition: number | null }[]) => dispatch({ type: 'pinsPlaced', placements }),
    };
}

// The cached list as the views read it. A function of its own, so the cache keeps its result while the list is unchanged.
function asReady(list: SubscriptionListResponse): ReaderSubscriptionsState {
    return { ...list, status: 'ready' };
}

// The custom title a typed one stands for: none when it is empty or the feed's own.
function customTitleOf(subscription: Subscription, title: string): string | null {
    const trimmed = title.trim();

    return trimmed === '' || trimmed === subscription.feedTitle ? null : trimmed;
}

// "CSS-Tricks", "CSS-Tricks and Sidebar.io", or a count past three names.
function feedNames(subscriptions: Subscription[]): string {
    if (subscriptions.length > 3)
        return `${subscriptions.length} feeds`;

    return joinNames(subscriptions.map((subscription) => subscription.title));
}

// Settings has no row to return to once its toast closes from inside, so focus goes back to the page.
function focusMain() {
    document.getElementById('main')?.focus();
}
