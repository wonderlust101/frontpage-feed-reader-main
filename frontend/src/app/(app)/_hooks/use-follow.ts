'use client';

// One catalogue feed's Follow: a press shows at once, each feed's requests take turns, and the last press wins. Undoing a
// follow of this visit asks nothing; leaving a feed followed earlier asks the app's Unsubscribe question.

import type { CategoryListResponse, Subscription, SubscriptionListResponse } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { useCatalogueFollows } from '@/features/subscriptions/hooks/use-catalogue-follows';
import { subscriptionErrorMessage } from '@/features/subscriptions/subscription-errors';
import type { RequestFailure } from '@/lib/api/browser';
import { inTurn } from '@/lib/in-turn';
import { reloadCounts } from '@/lib/query/client';
import { followTurn, madeFor, useFollows, useFollowStore } from '../_lib/follow-store';
import { READER_SOURCE } from '../_lib/reader-source';
import { useSidebarStore } from '../_lib/sidebar-store';

// `followed-now`: followed with one of these buttons since the page was loaded.
export type FollowState = 'none' | 'followed-now' | 'followed-before';

export interface FollowableFeed { id: string; title: string }

export interface Follow {
    state: FollowState;
    // Where a followed feed is filed; null until that is known.
    categoryName: string | null;
    press: () => void;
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

    // Once the lists are read again: only then has a new category its name. Undone by then, it is no longer news.
    async function announceFollowed(reloaded: Promise<void>) {
        await reloaded;

        const now = listed();

        if (!now || lastWish() === false)
            return;

        const name = nameOf(client.getQueryData(READER_SOURCE.categories.queryKey), now.categoryId);

        toasts.announce(name ? `Following ${feed.title}, in ${name}.` : `Following ${feed.title}.`);
    }

    async function sendFollow(): Promise<RequestFailure | null> {
        const { data, failure } = await follow([feed.id]);

        if (failure)
            return failure;

        store.getState().actions.followed(data);
        void announceFollowed(reloadCounts(client));

        return null;
    }

    async function sendUndo(subscriptionId: string): Promise<RequestFailure | null> {
        const failure = await undo(subscriptionId, madeFor(store.getState(), subscriptionId));

        if (failure)
            return failure;

        void reloadCounts(client);

        if (!lastWish())
            toasts.announce(`Unfollowed ${feed.title}.`);

        return null;
    }

    // Sends the last press, then any newer one that came in meanwhile; one that asks for what already is sends nothing.
    const send = async (): Promise<RequestFailure | null> => {
        const isWanted = lastWish();
        const now = listed();

        if (isWanted === (now !== undefined))
            return null;

        const failure = now ? await sendUndo(now.id) : await sendFollow();

        return lastWish() === isWanted ? failure : send();
    };

    // `pressed`: the button, which gets the focus back when a failure's toast closes from under it.
    const change = async (isWanted: boolean, pressed: Element | null): Promise<void> => {
        const isRunning = lastWish() !== undefined;

        // This feed's failure from before: the new press is the news.
        if (toasts.has(failedGroup))
            toasts.close();

        store.getState().actions.wish(feed.id, isWanted);

        // The request on its way goes on to this press when it answers.
        if (isRunning)
            return;

        const failure = await inTurn(followTurn(feed.id), send);
        const attempted = lastWish() === true;

        store.getState().actions.settle(feed.id);

        if (!failure)
            return;

        const refocus = () => {
            if (pressed instanceof HTMLElement)
                pressed.focus();
        };

        toasts.fail(failure, {
            lead: attempted ? 'Couldn’t Follow' : 'Couldn’t Undo',
            name: feed.title,
            reason: subscriptionErrorMessage(failure),
            retry: () => void change(attempted, pressed),
            afterRetry: refocus,
            refocus,
            group: failedGroup,
        });
    };

    function press() {
        if (subscription && state === 'followed-before')
            sidebar.getState().actions.confirmUnsubscribe(subscription);
        else
            void change(state === 'none', document.activeElement);
    }

    return { state, categoryName: isFollowed && subscription ? nameOf(categories, subscription.categoryId) : null, press };
}

function subscriptionTo(feedId: string, list: SubscriptionListResponse | undefined): Subscription | undefined {
    return list?.subscriptions.find((entry) => entry.feedId === feedId);
}

// Null while the list doesn't have the category yet (it was made just now).
function nameOf(list: CategoryListResponse | undefined, categoryId: string | null): string | null {
    if (categoryId === null)
        return UNCATEGORIZED_NAME;

    return list?.categories.find((category) => category.id === categoryId)?.name ?? null;
}
