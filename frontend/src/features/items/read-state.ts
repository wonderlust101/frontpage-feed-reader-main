// How a read or unread change lands in the cached lists and articles, at once, before the server answers. Each gives back
// the same object when nothing changes, so the rows that didn't change never redraw.

import { UNCATEGORIZED, type ItemListResponse, type ItemResponse, type ItemSummary } from '@frontpage/shared';
import type { InfiniteData } from '@tanstack/react-query';
import type { ScopeIds } from './items-query';

// How far a feed's unread count moves; its category comes along so the sidebar can move that too.
export interface UnreadShift { feedId: string; categoryId: string | null; by: number }

export type ListData = InfiniteData<ItemListResponse, string | null>;

export function withReadMarks(data: ListData, ids: ReadonlySet<string>, isRead: boolean): ListData {
    return withRows(data, (item) => ids.has(item.id), isRead);
}

// `asOf`: leaves the articles that were first seen later.
export function withScopeRead(data: ListData, scope: ScopeIds, asOf?: string): ListData {
    return withRows(data, (item) => isInScope(item, scope) && (!asOf || Date.parse(item.firstSeenAt) < Date.parse(asOf)), true);
}

// The article and its neighbours, which carry read state too.
export function withItemRead(response: ItemResponse, ids: ReadonlySet<string>, isRead: boolean): ItemResponse {
    const changes = (entry: { id: string; isRead: boolean } | null) => entry !== null && ids.has(entry.id) && entry.isRead !== isRead;

    if (!changes(response.item) && !changes(response.newer) && !changes(response.older))
        return response;

    return {
        item: changes(response.item) ? { ...response.item, isRead } : response.item,
        newer: response.newer && changes(response.newer) ? { ...response.newer, isRead } : response.newer,
        older: response.older && changes(response.older) ? { ...response.older, isRead } : response.older,
    };
}

export function isInScope(item: ItemSummary, scope: ScopeIds): boolean {
    if (scope.kind === 'all')
        return true;

    if (scope.kind === 'feed')
        return item.feed.id === scope.id;

    return item.feed.categoryId === (scope.id === UNCATEGORIZED ? null : scope.id);
}

// Each feed's unread count after marking `items` read (or unread), skipping rows already that way.
export function unreadShifts(items: ItemSummary[], isRead: boolean): UnreadShift[] {
    const shifts = new Map<string, UnreadShift>();

    for (const item of items) {
        if (item.isRead === isRead)
            continue;

        const shift = shifts.get(item.feed.id) ?? { feedId: item.feed.id, categoryId: item.feed.categoryId, by: 0 };

        shift.by += isRead ? -1 : 1;
        shifts.set(item.feed.id, shift);
    }

    return [...shifts.values()];
}

function withRows(data: ListData, matches: (item: ItemSummary) => boolean, isRead: boolean): ListData {
    let isChanged = false;
    const nextPages = data.pages.map((page) => {
        if (!page.items.some((item) => matches(item) && item.isRead !== isRead))
            return page;

        isChanged = true;

        return { ...page, items: page.items.map((item) => (matches(item) && item.isRead !== isRead ? { ...item, isRead } : item)) };
    });

    return isChanged ? { ...data, pages: nextPages } : data;
}
