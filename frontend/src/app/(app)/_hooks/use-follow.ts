'use client';

// One catalogue feed's Follow: a press shows at once, each feed's requests take turns, and the last press wins. Undoing a
// follow of this visit asks nothing; leaving a feed followed earlier asks the app's Unsubscribe question.

import type { CategoryListResponse, Subscription, SubscriptionListResponse } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { useCatalogueFollows } from '@/features/subscriptions/hooks/use-catalogue-follows';
import { feedTurn } from '@/features/subscriptions/reader-subscriptions';
import { subscriptionErrorMessage } from '@/features/subscriptions/subscription-errors';
import type { RequestFailure } from '@/lib/api/browser';
import { inTurn } from '@/lib/in-turn';
import { reloadCounts } from '@/lib/query/client';
import { focusHeadingIfLost } from '../_lib/focus-page-heading';
import { madeFor, useFollows, useFollowStore } from '../_lib/follow-store';
import { READER_SOURCE } from '../_lib/reader-source';
import { useSidebarStore } from '../_lib/sidebar-store';

// `followed-now`: followed with one of these buttons since the page was loaded.
export type FollowState = 'none' | 'followed-now' | 'followed-before';

export interface FollowableFeed { id: string; title: string }

export interface Follow {
    state: FollowState;
    // Where a followed feed is filed, and that category's color as CSS; null until that is known.
    categoryName: string | null;
    categoryColor: string | null;
    // `button`: the one pressed, which gets the focus back after a question or a failure.
    press: (button?: HTMLElement) => void;
}

export function useFollow(feed: FollowableFeed): Follow {
    const store = useFollowStore();
    // The reader's own lists, never the nearest source: an unfollowed article's page stands in the catalogue's.
    const client = useFollows((state) => state.client);
    const { data: subscription } = useQuery({ ...READER_SOURCE.subscriptions, select: (list) => subscriptionTo(feed.id, list) }, client);
    const { data: categories } = useQuery(READER_SOURCE.categories, client);
    const wish = useFollows((state) => state.wishes[feed.id]);
    const isOwn = useFollows((state) => subscription !== undefined && subscription.id in state.filedIn);
    const { follow, undo } = useCatalogueFollows(client);
    const sidebar = useSidebarStore();
    const toasts = useFeedbackActions();
    const failedGroup = `follow-failed:${feed.id}`;
    const isFollowed = wish ?? subscription !== undefined;
    const followedState = wish || isOwn ? 'followed-now' : 'followed-before';
    const state = isFollowed ? followedState : 'none';

    // As they are when an answer comes in, which may be ahead of this render.
    function lastWish() {
        return store.getState().wishes[feed.id];
    }

    function listed() {
        return subscriptionTo(feed.id, client.getQueryData(READER_SOURCE.subscriptions.queryKey));
    }

    // How the presses ended, for a screen reader. A new category has its name only once the categories are read again; a press
    // made by then speaks for itself.
    async function announce(isWanted: boolean, reloaded: Promise<void>) {
        // An undo needs nothing from the reload.
        if (!isWanted && !listed()) {
            toasts.announce(`Unsubscribed from ${feed.title}.`);

            return;
        }

        await reloaded;

        const now = listed();

        if (lastWish() !== undefined)
            return;

        if (now) {
            const name = categoryOf(client.getQueryData(READER_SOURCE.categories.queryKey), now.categoryId)?.name;

            toasts.announce(name ? `Following ${feed.title}, in ${name}.` : `Following ${feed.title}.`);
        }
    }

    async function sendFollow(): Promise<RequestFailure | null> {
        const { data, failure } = await follow([feed.id]);

        if (data)
            store.getState().actions.followed(data);

        return failure;
    }

    // Sends the last press, then any newer one that came in meanwhile; one that asks for what already is sends nothing.
    const send = async (): Promise<RequestFailure | null> => {
        const isWanted = lastWish();
        const now = listed();

        if (isWanted === (now !== undefined))
            return null;

        // Followed before this visit after all (the list was out of date): only the question may take it away.
        if (now && !(now.id in store.getState().filedIn))
            return null;

        const failure = now ? await undo(now.id, madeFor(store.getState(), now.id)) : await sendFollow();

        return lastWish() === isWanted ? failure : send();
    };

    const change = async (isWanted: boolean, button?: HTMLElement): Promise<void> => {
        const isRunning = lastWish() !== undefined;

        // This feed's failure from before: the new press is the news.
        if (toasts.has(failedGroup))
            toasts.close();

        store.getState().actions.wish(feed.id, isWanted);

        // The request on its way goes on to this press when it answers.
        if (isRunning)
            return;

        const failure = await inTurn(feedTurn(feed.id), send);
        const attempted = lastWish() === true;

        store.getState().actions.settle(feed.id);

        // The session ended: the reader is on the way to sign in.
        if (failure?.status === 401)
            return;

        // After a failure too: another feed's reload was put off while this request ran, so its new category has no name yet.
        const reloaded = reloadCounts(client);

        if (!failure)
            return announce(attempted, reloaded);

        // A button that no longer shows (on a page the reader left, or in a bar) takes no focus.
        const refocus = () => {
            button?.focus();
            focusHeadingIfLost();
        };

        toasts.fail(failure, {
            lead: attempted ? 'Couldn’t Follow' : 'Couldn’t Undo',
            name: feed.title,
            reason: subscriptionErrorMessage(failure),
            retry: () => void change(attempted, button),
            afterRetry: refocus,
            refocus,
            group: failedGroup,
        });
    };

    function press(button?: HTMLElement) {
        if (subscription && state === 'followed-before')
            sidebar.getState().actions.confirmUnsubscribe(subscription, button);
        else
            void change(state === 'none', button);
    }

    const category = isFollowed && subscription ? categoryOf(categories, subscription.categoryId) : undefined;

    return { state, categoryName: category?.name ?? null, categoryColor: category?.color ?? null, press };
}

function subscriptionTo(feedId: string, list: SubscriptionListResponse | undefined): Subscription | undefined {
    return list?.subscriptions.find((entry) => entry.feedId === feedId);
}

// None while the list doesn't have the category yet (it was made just now).
function categoryOf(list: CategoryListResponse | undefined, categoryId: string | null): { name: string; color: string } | undefined {
    if (categoryId === null)
        return { name: UNCATEGORIZED_NAME, color: NO_FIELD.color };

    const category = list?.categories.find((entry) => entry.id === categoryId);

    return category && { name: category.name, color: fieldOrNone(category.color).color };
}
