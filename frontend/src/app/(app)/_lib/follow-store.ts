// What this visit knows about following: the last press on each feed while its request runs, and which follows are its own.
// Whether a feed is followed is for the reader's list to say. One store above the pages, so every button for a feed agrees.

import type { FollowCatalogueResponse } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '@/lib/store-context';

export interface FollowActions {
    wish: (feedId: string, isWanted: boolean) => void;
    // The feed's requests are done: the reader's list speaks for it again.
    settle: (feedId: string) => void;
    followed: (answer: FollowCatalogueResponse) => void;
    seeNews: () => void;
}

export interface FollowStoreState {
    // The reader's own cache: an unfollowed article's page has another one around it.
    client: QueryClient;
    // By feed id: whether the last press asked to follow it.
    wishes: Readonly<Record<string, boolean>>;
    // This visit's follows by subscription id (a feed followed again elsewhere has a new one), with the category each went to.
    filedIn: Readonly<Record<string, string | null>>;
    // Their feeds, undone ones included: what a card can ask without the reader's list.
    filedFeedIds: readonly string[];
    madeCategoryIds: readonly string[];
    // The feeds asked for since the front page was last open, undone ones included.
    news: readonly string[];
    actions: FollowActions;
}

export const { Provider: FollowStoreProvider, useSelect: useFollows, useStoreApi: useFollowStore } = createStoreContext(createFollowStore, 'useFollows');

export function createFollowStore(client: QueryClient) {
    return createStore<FollowStoreState>()((set) => ({
        client,
        wishes: {},
        filedIn: {},
        filedFeedIds: [],
        madeCategoryIds: [],
        news: [],
        actions: {
            wish: (feedId, isWanted) => set((state) => ({
                wishes: { ...state.wishes, [feedId]: isWanted },
                news: isWanted && !state.news.includes(feedId) ? [...state.news, feedId] : state.news,
            })),
            settle: (feedId) => set((state) => ({ wishes: Object.fromEntries(Object.entries(state.wishes).filter(([id]) => id !== feedId)) })),
            followed: ({ subscriptions, newCategoryIds, newSubscriptionIds }) => set((state) => {
                const added = subscriptions.filter((subscription) => newSubscriptionIds.includes(subscription.id));

                return {
                    filedIn: { ...state.filedIn, ...Object.fromEntries(added.map((subscription) => [subscription.id, subscription.categoryId])) },
                    filedFeedIds: [...state.filedFeedIds, ...added.map((subscription) => subscription.feedId)],
                    madeCategoryIds: [...state.madeCategoryIds, ...newCategoryIds],
                };
            }),
            seeNews: () => set({ news: [] }),
        },
    }));
}

// The category this visit made for a follow, to go with its undo if that leaves it empty. Worked out when asked: of two
// feeds followed together, the answer that names the category may come second.
export function madeFor(state: FollowStoreState, subscriptionId: string): string[] {
    return state.madeCategoryIds.filter((id) => id === state.filedIn[subscriptionId]);
}
