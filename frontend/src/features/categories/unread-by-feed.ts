// Each followed feed's unread count, from the categories' list (its `feeds`), which the cache already holds.

import type { CategoryListResponse } from '@frontpage/shared';

export function unreadByFeed(list: CategoryListResponse | undefined): ReadonlyMap<string, number> {
    return new Map((list?.feeds ?? []).map(({ feedId, unread }) => [feedId, unread]));
}
