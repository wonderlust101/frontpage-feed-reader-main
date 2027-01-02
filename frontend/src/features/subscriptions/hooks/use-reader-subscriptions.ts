'use client';

// A signed-in reader's subscriptions from the query cache. Moves, renames and unsubscribes show at once and roll
// back on a refusal; moves and unsubscribes offer Undo; a 404 (gone in another tab) reloads the list.

import type { Route } from 'next';
import {
    MAX_CUSTOM_TITLE_LENGTH,
    isReadableName,
    type MoveSubscriptionsRequest,
    type RemoveSubscriptionsRequest,
    type RemoveSubscriptionsResponse,
    type RestoreSubscriptionsResponse,
    type SubscribeRequest,
    type SubscribeResponse,
    type Subscription,
    type SubscriptionDetail,
    type SubscriptionListResponse,
    type SubscriptionResponse,
    type SubscriptionUndo,
    type UpdateSubscriptionRequest,
} from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { UNDO_WINDOW_MS, type NewToast } from '@/components/feedback/toast-queue';
import { isFocusInToast, useFeedbackActions } from '@/components/feedback/feedback-store';
import type { RequestFailure } from '@/lib/api/browser';
import { inTurn } from '@/lib/in-turn';
import { createLastSaved } from '@/lib/last-saved';
import { joinNames, MAX_NAMED } from '@/lib/join-names';
import { reloadList } from '@/lib/query/client';
import { SUBSCRIPTIONS_KEY, SUBSCRIPTIONS_ONLY } from '@/lib/query/keys';
import { readerFeedHref } from '@/lib/routes';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { feedLayouts } from '../feed-layouts';
import { feedTurn, readerSubscriptionsReducer, type FeedFocus, type ReaderSubscriptionsAction, type ReaderSubscriptionsState } from '../reader-subscriptions';
import { subscriptionsQuery } from '../subscriptions-query';
import { subscriptionErrorMessage } from '../subscription-errors';

interface ReaderSubscriptionsOptions {
    // A category's name for toasts ("Moved to Design"); null is Uncategorized.
    categoryName: (categoryId: string | null) => string;
    // Unread counts per category changed (feeds moved, left or came back).
    onCountsChanged?: () => void;
}

// `undo` is null when too many feeds went to list them; those can't come back. `areMarksLost`: too many read marks did, so the
// feeds come back without them.
// `onRestored` is told a feed page's href when Undo brings the feed back (the shell routes the reader to it).
interface Unsubscribed extends RemoveSubscriptionsResponse { subscriptions: Subscription[]; onRestored?: (href: Route) => void }

// How adding a feed ended: `foundOn` is the page its feed was found on; `already` points at the reader's subscription.
export type SubscribeOutcome =
    | { kind: 'added'; subscription: SubscriptionDetail; foundOn: string | null }
    | { kind: 'already'; subscriptionId: string }
    | { kind: 'failed'; failure: RequestFailure }
    | { kind: 'cancelled' };

// The server gives up on finding a feed after 30 s (a page, its link or its usual feed addresses), and answers 504.
const SUBSCRIBE_TIMEOUT_MS = 40_000;

// Until the list is read: the server couldn't, so the browser is asking (loading), or that failed too (error).
const LOADING: ReaderSubscriptionsState = { status: 'loading', subscriptions: [] };

const LOAD_FAILED: ReaderSubscriptionsState = { ...LOADING, status: 'error' };

const MOVED_GROUP = 'feeds-moved';

// The unsubscribe toast's story: unsubscribes made while it shows (or waits behind an error) join it.
const UNSUBSCRIBED_GROUP = 'feeds-unsubscribed';

export function useReaderSubscriptions(options: ReaderSubscriptionsOptions) {
    const { categoryName, onCountsChanged } = options;
    const toasts = useFeedbackActions();
    const client = useQueryClient();
    const { data, errorUpdatedAt } = useQuery({ ...subscriptionsQuery, select: asReady });
    // Still failed while Try Again reads it, so the error on screen stays put instead of flashing the skeleton.
    const state = data ?? (errorUpdatedAt > 0 ? LOAD_FAILED : LOADING);
    const write = useListWrite(SUBSCRIPTIONS_ONLY);
    const [savedCategories] = useState(() => createLastSaved<string | null>());
    const [savedTitles] = useState(() => createLastSaved<Pick<Subscription, 'customTitle' | 'title'>>());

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

    // The actions, with focus landing on the rows of the screen that acts (the sidebar, or Settings): one list, any screen.
    function withFocus(focus: FeedFocus) {
        // A 401 has already sent the reader to sign in, so it shows nothing; a 404 reloads the list first, since it means the
        // list was out of date. Only a failure that retrying can fix offers Try again. `refocus`: where focus goes when the
        // toast closes from inside; the feeds' rows when they are still there.
        function showFailure(lead: string, name: string, failure: RequestFailure, retry: () => void, refocusTo?: () => void) {
            const refocus = refocusTo ?? focus.home;

            // A feed or a category may be what is gone.
            if (failure.status === 404) {
                void reload();
                onCountsChanged?.();
            }

            toasts.fail(failure, { lead, name, reason: subscriptionErrorMessage(failure), retry, refocus });
        }

        // Adds a feed (or the feed a site links to). `signal`: the reader's Cancel, which stops it on the server too.
        async function subscribe(url: string, categoryId: string | null, signal: AbortSignal): Promise<SubscribeOutcome> {
            const body = { url, categoryId } satisfies SubscribeRequest;
            const { data, failure } = await write<SubscribeResponse>('POST', '/api/subscriptions', body, { timeoutMs: SUBSCRIBE_TIMEOUT_MS, signal });

            if (data) {
                // Joins the list like a feed brought back by Undo.
                dispatch({ type: 'restored', subscriptions: [data.subscription] });
                onCountsChanged?.();

                return { kind: 'added', subscription: data.subscription, foundOn: data.foundOn };
            }

            if (signal.aborted)
                return { kind: 'cancelled' };

            if (failure.code === 'already_subscribed' && failure.subscriptionId)
                return { kind: 'already', subscriptionId: failure.subscriptionId };

            return { kind: 'failed', failure };
        }

        // The add-feed card's Undo: the feed goes at once, with no toast or confirm, since the card that offered it is still
        // in front of the reader. Resolves to why it couldn't, with the feed back in the list, or null (a 404: already gone).
        async function takeBack(subscription: Subscription): Promise<RequestFailure | null> {
            const body = { ids: [subscription.id] } satisfies RemoveSubscriptionsRequest;

            dispatch({ type: 'removed', ids: body.ids });

            // In the feed's turn, as `unsubscribe` below, for the same reasons.
            const failure = await inTurn(feedTurn(subscription.feedId), async () => {
                dispatch({ type: 'removed', ids: body.ids });

                const result = await send('POST', '/delete', body);

                if (!result.failure || result.failure.status === 404)
                    return null;

                dispatch({ type: 'restored', subscriptions: [subscription] });

                return result.failure;
            });

            if (failure)
                return failure;

            onCountsChanged?.();

            return null;
        }

        // Resolves to whether the move was saved. Each subscription's `categoryId` is where it is now, for the rollback.
        const moveTo = async (subscriptions: Subscription[], categoryId: string | null): Promise<boolean> => {
            const ids = subscriptions.map((subscription) => subscription.id);

            subscriptions.forEach((subscription) => savedCategories.begin(subscription.id, subscription.categoryId));
            dispatch({ type: 'moved', ids, categoryId });

            // Not in turn, as a rename is: a later move's message would take the place of this one's refusal.
            const { failure } = await send('PUT', '/category', { ids, categoryId } satisfies MoveSubscriptionsRequest);

            if (!failure) {
                ids.forEach((id) => savedCategories.saved(id, categoryId));
                onCountsChanged?.();

                return true;
            }

            const saved = subscriptions.map((subscription) => ({ ...subscription, categoryId: savedCategories.refused(subscription.id) }));

            dispatch({ type: 'moveFailed', attempted: categoryId, previous: saved });

            showFailure('Couldn’t move', feedNames(subscriptions), failure, () => void moveTo(saved, categoryId), () => focus.feeds(saved));

            return false;
        };

        // Each feed goes back to the category it came from (one request per category), from `movedTo`, where they are now.
        // Undo removes the toast, and the move removes the feeds' rows where they were; when focus was on either (it is on
        // nothing now), it goes to the feeds moved back. Ctrl/⌘+Z pressed anywhere else leaves it there.
        async function moveBack(subscriptions: Subscription[], movedTo: string | null) {
            toasts.withdraw(MOVED_GROUP);

            const byCategory = [...Map.groupBy(subscriptions, (subscription) => subscription.categoryId)];
            const saved = await Promise.all(byCategory.map(([cameFrom, group]) => moveTo(group.map((feed) => ({ ...feed, categoryId: movedTo })), cameFrom)));
            // Those the server refused have a toast of their own.
            const back = byCategory.flatMap(([, group], index) => (saved[index] ? group : []));

            // Undo closed the toast that said what happened, so a screen reader hears what it did.
            if (back.length > 0)
                toasts.announce(`Moved back: ${feedNames(back)}.`);

            if (isFocusInToast())
                focus.feeds(back.length > 0 ? back : subscriptions.map((feed) => ({ ...feed, categoryId: movedTo })));
        }

        const move = async (subscriptions: Subscription[], categoryId: string | null) => {
            const moving = subscriptions.filter((subscription) => subscription.categoryId !== categoryId);

            if (moving.length === 0)
                return true;

            const ok = await moveTo(moving, categoryId);

            if (!ok)
                return false;

            toasts.show({
                tone: 'done',
                icon: 'categories',
                // Desk language: a feed is filed under a category.
                lead: `Filed under ${categoryName(categoryId)}`,
                name: feedNames(moving),
                onUndo: () => void moveBack(moving, categoryId),
                // Dismiss: where the feeds are now.
                refocus: () => focus.feeds(moving.map((subscription) => ({ ...subscription, categoryId }))),
                group: MOVED_GROUP,
            });

            return true;
        };

        // A feed filed by drag: no toast, since the row it landed on offers Undo in place. Resolves to that Undo once the move
        // is saved; null when nothing moved or the move failed (which has its error toast).
        const file = async (subscriptions: Subscription[], categoryId: string | null): Promise<(() => void) | null> => {
            const moving = subscriptions.filter((subscription) => subscription.categoryId !== categoryId);

            if (moving.length === 0 || !(await moveTo(moving, categoryId)))
                return null;

            return () => void moveBack(moving, categoryId);
        };

        // One request per unsubscribe, since two undos together could pass the server's size limit. Feeds that can't come
        // back are named in one error toast.
        const restore = async (entries: (Unsubscribed & { undo: SubscriptionUndo })[]) => {
            const shouldFocus = isFocusInToast();

            toasts.withdraw(UNSUBSCRIBED_GROUP);

            const results = await Promise.all(entries.map((entry) => send<RestoreSubscriptionsResponse>('POST', '/restore', entry.undo)));
            const failed: (Unsubscribed & { undo: SubscriptionUndo })[] = [];
            let firstFailure: RequestFailure | null = null;

            for (const [index, result] of results.entries()) {
                const entry = entries[index];

                if (!entry)
                    continue;

                if (result.data) {
                    dispatch({ type: 'restored', subscriptions: result.data.subscriptions });

                    for (const back of result.data.subscriptions)
                        entry.onRestored?.(readerFeedHref(back.slug));
                }

                const refused = new Set(result.data?.failed.map((refusal) => refusal.id));
                const notBack = result.failure ? entry.subscriptions : entry.subscriptions.filter((subscription) => refused.has(subscription.id));

                if (notBack.length > 0) {
                    failed.push({ ...entry, subscriptions: notBack });
                    firstFailure = firstFailure ?? result.failure ?? { status: 409, code: result.data?.failed[0]?.code, retryable: false };
                }
            }

            onCountsChanged?.();

            if (firstFailure) {
                showFailure('Couldn’t restore', feedNames(failed.flatMap((entry) => entry.subscriptions)), firstFailure, () => void restore(failed));

                return;
            }

            // Undo removed the toast under the reader's focus: it goes to the feeds that came back.
            if (shouldFocus)
                focus.feeds(entries.flatMap((entry) => entry.subscriptions));
        };

        function unsubscribedToast(entries: Unsubscribed[]): NewToast {
            const restorable = entries.filter((entry): entry is Unsubscribed & { undo: SubscriptionUndo } => entry.undo !== null);
            const lost = entries.filter((entry) => entry.undo === null).flatMap((entry) => entry.subscriptions);
            const notBack = lost.length > 0 ? feedNames(lost) : entries.some((entry) => entry.areMarksLost) ? 'what you’ve read' : null;

            return {
                tone: 'done',
                icon: 'delete',
                lead: 'Unsubscribed',
                name: feedNames(entries.flatMap((entry) => entry.subscriptions)),
                message: notBack ? `Undo can’t bring back ${notBack}.` : undefined,
                onUndo: restorable.length > 0 ? () => void restore(restorable) : undefined,
                refocus: focus.home,
                group: UNSUBSCRIBED_GROUP,
                windowMs: UNDO_WINDOW_MS,
            };
        }

        // One request unsubscribes them all, or none; resolves to whether it did. The caller confirms first.
        const unsubscribe = async (subscriptions: Subscription[], onRestored?: (href: Route) => void): Promise<boolean> => {
            const ids = subscriptions.map((subscription) => subscription.id);

            dispatch({ type: 'removed', ids });

            // A Follow pressed on one of them meanwhile (useFollow) waits: sent first, it would be lost. It then goes by the list,
            // so a refusal puts them back within the turn.
            const { data, failure } = await inTurn(subscriptions.map((subscription) => feedTurn(subscription.feedId)), async () => {
                const body = { ids } satisfies RemoveSubscriptionsRequest;

                // Again: a read of the list that landed while this waited may have brought the rows back.
                dispatch({ type: 'removed', ids });

                const result = await send<RemoveSubscriptionsResponse>('POST', '/delete', body);

                if (result.failure && result.failure.status !== 404)
                    dispatch({ type: 'restored', subscriptions });

                return result;
            });

            if (failure) {
                // A 404: they were already gone (another tab), so their rows don't come back.
                const isGone = failure.status === 404;
                const refocus = isGone ? focus.home : () => focus.feeds(subscriptions);

                showFailure('Couldn’t unsubscribe', feedNames(subscriptions), failure, () => void unsubscribe(subscriptions, onRestored), refocus);

                return false;
            }

            onCountsChanged?.();

            // Joins an unsubscribe toast still showing (or waiting behind an error), so a second unsubscribe doesn't take the
            // first one's Undo away. A new toast restarts the time to undo.
            const joined = [...toasts.groupItems<Unsubscribed>(UNSUBSCRIBED_GROUP), { ...data, subscriptions, onRestored }];

            toasts.setGroupItems(UNSUBSCRIBED_GROUP, joined);
            toasts.show(unsubscribedToast(joined));

            return true;
        };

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

            savedTitles.begin(subscription.id, { customTitle: subscription.customTitle, title: subscription.title });
            dispatch({ type: 'retitled', id: subscription.id, customTitle, title: attempted });

            // One retitle of a feed at a time, so the last slug applied is the newest (as category renames).
            const { data, failure } = await inTurn(`subscription:${subscription.id}`, () =>
                send<SubscriptionResponse>('PATCH', `/${subscription.id}`, { customTitle } satisfies UpdateSubscriptionRequest),
            );

            if (failure) {
                const savedTitle = savedTitles.refused(subscription.id);

                dispatch({ type: 'retitleSettled', id: subscription.id, attempted, ...savedTitle });

                // The session ended: the reader is on their way to sign in, so there is nothing to reopen.
                if (failure.status === 401)
                    return undefined;

                if (failure.status === 404)
                    void reload();

                toasts.clearError();

                // A newer rename has taken this one's place: it is the one the reader is waiting on, so this refusal is moot.
                const showing = client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.find((entry) => entry.id === subscription.id);
                const isBack = showing?.title === savedTitle.title;

                return isBack ? subscriptionErrorMessage(failure) : undefined;
            }

            savedTitles.saved(subscription.id, { customTitle: data.subscription.customTitle, title: data.subscription.title });
            dispatch({
                type: 'retitleSettled',
                id: subscription.id,
                attempted,
                customTitle: data.subscription.customTitle,
                title: data.subscription.title,
                slug: data.subscription.slug,
            });

            return undefined;
        }

        return { move, file, unsubscribe, checkTitle, rename, subscribe, takeBack };
    }

    return {
        state,
        withFocus,
        reload,
        uncategorize: (categoryIds: string[]) => dispatch({ type: 'uncategorized', categoryIds }),
        placePins: (placements: { id: string; pinPosition: number | null }[]) => dispatch({ type: 'pinsPlaced', placements }),
        ...feedLayouts(dispatch, send),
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
    if (subscriptions.length > MAX_NAMED)
        return `${subscriptions.length} feeds`;

    return joinNames(subscriptions.map((subscription) => subscription.title));
}
