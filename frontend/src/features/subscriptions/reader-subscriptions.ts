// A signed-in reader's subscriptions in the browser: how each change the reader makes lands in the cached server list. A
// rollback only undoes its own attempt, so a newer edit made in the meantime stays.

import type { PageLayout, Subscription, SubscriptionListResponse } from '@frontpage/shared';

// Where focus goes after feeds change, on the screen that made the change: their rows as that screen draws them, or
// the screen's home (All Items, or Settings' heading) when the rows are gone.
export interface FeedFocus {
    feeds: (feeds: Subscription[]) => void;
    home: () => void;
}

// `loading` is a list the server couldn't read, now asked for from the browser; `error` means that failed too, and
// Settings offers a retry.
export interface ReaderSubscriptionsState extends SubscriptionListResponse {
    status: 'loading' | 'ready' | 'error';
}

// Where a feed can move: a category, or Uncategorized (`id` null). `color` is the dot's CSS color; `startsGroup` puts a
// rule before it in Move to category › (the sidebar's groups).
export interface FeedDestination { id: string | null; name: string; color: string; startsGroup?: boolean }

export type ReaderSubscriptionsAction =
    | { type: 'moved'; ids: string[]; categoryId: string | null }
    | { type: 'moveFailed'; attempted: string | null; previous: { id: string; categoryId: string | null }[] }
    | { type: 'retitled'; id: string; customTitle: string | null; title: string }
    // A retitle's answer (the old title on a refusal, the server's on success), unless a newer one has taken its place; once
    // saved, the server's slug even then (as a category's rename).
    | { type: 'retitleSettled'; id: string; attempted: string; customTitle: string | null; title: string; slug?: string }
    | { type: 'removed'; ids: string[] }
    | { type: 'restored'; subscriptions: Subscription[] }
    | { type: 'uncategorized'; categoryIds: string[] }
    | { type: 'pinsPlaced'; placements: { id: string; pinPosition: number | null }[] }
    | { type: 'layoutSet'; ids: readonly string[]; layout: PageLayout | null }
    // A retry's answer: the subscription as the server has it now, health and times included.
    | { type: 'retried'; subscription: Subscription };

export function readerSubscriptionsReducer(state: SubscriptionListResponse, action: ReaderSubscriptionsAction): SubscriptionListResponse {
    switch (action.type) {
        case 'moved': {
            const ids = new Set(action.ids);

            return update(state, (subscription) => (ids.has(subscription.id) ? { categoryId: action.categoryId } : null));
        }
        case 'moveFailed': {
            const previous = new Map(action.previous.map((entry) => [entry.id, entry.categoryId]));

            return update(state, (subscription) => {
                const isStillAttempted = previous.has(subscription.id) && subscription.categoryId === action.attempted;

                return isStillAttempted ? { categoryId: previous.get(subscription.id) ?? null } : null;
            });
        }
        case 'retitled':
            return update(state, (subscription) => (subscription.id === action.id ? { customTitle: action.customTitle, title: action.title } : null));
        case 'retitleSettled':
            return update(state, (subscription) => {
                if (subscription.id !== action.id)
                    return null;

                const slug = action.slug === undefined ? null : { slug: action.slug };

                return subscription.title === action.attempted ? { customTitle: action.customTitle, title: action.title, ...slug } : slug;
            });
        case 'removed': {
            const ids = new Set(action.ids);

            return { ...state, subscriptions: state.subscriptions.filter((subscription) => !ids.has(subscription.id)) };
        }
        case 'restored': {
            const back = new Set(action.subscriptions.map((subscription) => subscription.id));

            return { ...state, subscriptions: [...state.subscriptions.filter((subscription) => !back.has(subscription.id)), ...action.subscriptions] };
        }
        case 'uncategorized': {
            const categoryIds = new Set(action.categoryIds);

            return update(state, (subscription) => (subscription.categoryId && categoryIds.has(subscription.categoryId) ? { categoryId: null } : null));
        }
        case 'pinsPlaced': {
            const positions = new Map(action.placements.map((placement) => [placement.id, placement.pinPosition]));

            return update(state, (subscription) => (positions.has(subscription.id) ? { pinPosition: positions.get(subscription.id) ?? null } : null));
        }
        case 'layoutSet': {
            const ids = new Set(action.ids);

            return update(state, (subscription) => (ids.has(subscription.id) ? { layout: action.layout } : null));
        }
        case 'retried':
            return update(state, (subscription) => (subscription.id === action.subscription.id ? action.subscription : null));
    }
}

// Whose turn it is (inTurn) for a feed: following it and leaving it never overlap.
export function feedTurn(feedId: string): string {
    return `feed:${feedId}`;
}

// `change` returns the fields to change on a subscription, or null to leave it as it is.
function update(state: SubscriptionListResponse, change: (subscription: Subscription) => Partial<Subscription> | null): SubscriptionListResponse {
    return {
        ...state,
        subscriptions: state.subscriptions.map((subscription) => {
            const changes = change(subscription);

            return changes ? { ...subscription, ...changes } : subscription;
        }),
    };
}
