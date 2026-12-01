// A signed-in reader's subscriptions in the browser: the server's list, then every change the reader makes. A rollback
// only undoes its own attempt, so a newer edit made in the meantime stays.

import type { Subscription, SubscriptionListResponse } from '@frontpage/shared';

// `error` means the first load failed; Settings then offers a retry.
export type ReaderSubscriptionsState = {
    status: 'ready' | 'error';
    subscriptions: Subscription[];
};

export type ReaderSubscriptionsAction =
    | { type: 'loaded'; list: SubscriptionListResponse }
    | { type: 'moved'; ids: string[]; categoryId: string | null }
    | { type: 'moveFailed'; attempted: string | null; previous: { id: string; categoryId: string | null }[] }
    | { type: 'retitled'; id: string; customTitle: string | null; title: string }
    | { type: 'removed'; ids: string[] }
    | { type: 'restored'; subscriptions: Subscription[] }
    | { type: 'uncategorized'; categoryIds: string[] }
    | { type: 'pinsPlaced'; placements: { id: string; pinPosition: number | null }[] };

// A feed's own page in the reader: its articles, as a category page shows a category's.
export function readerFeedHref(feedId: string): string {
    return `/user/f/${feedId}`;
}

export function initReaderSubscriptions(list: SubscriptionListResponse | null): ReaderSubscriptionsState {
    return list ? { status: 'ready', subscriptions: list.subscriptions } : { status: 'error', subscriptions: [] };
}

export function readerSubscriptionsReducer(state: ReaderSubscriptionsState, action: ReaderSubscriptionsAction): ReaderSubscriptionsState {
    switch (action.type) {
        case 'loaded':
            return initReaderSubscriptions(action.list);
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
    }
}

// `change` returns the fields to change on a subscription, or null to leave it as it is.
function update(state: ReaderSubscriptionsState, change: (subscription: Subscription) => Partial<Subscription> | null): ReaderSubscriptionsState {
    return {
        ...state,
        subscriptions: state.subscriptions.map((subscription) => {
            const changes = change(subscription);

            return changes ? { ...subscription, ...changes } : subscription;
        }),
    };
}
