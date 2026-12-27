// What a list on screen is missing: how many articles of a later read of its first page ("the look") are new to it, that
// read taking the list's place, and the words for it.

import type { ItemListResponse } from '@frontpage/shared';
import type { ListData } from './read-state';

// `hasMore`: the whole look is new and there are more behind it, so the count is only where it starts.
export interface NewArticles { count: number; hasMore: boolean }

// An article's `firstSeenAt` is when its saving began, so one being saved as the list was read says a moment before.
const SAVING_MS = 60_000;

// New: unread, not in the list, and first seen since it was read. An older unread one can move up (the Unread filter), and
// isn't. null when there are none.
export function newArticles(list: ListData, look: ItemListResponse): NewArticles | null {
    const asOf = list.pages[0]?.asOf;

    if (asOf === undefined)
        return null;

    const since = Date.parse(asOf) - SAVING_MS;
    const shown = new Set(list.pages.flatMap((page) => page.items.map((item) => item.id)));
    const count = look.items.filter((item) => !item.isRead && !shown.has(item.id) && Date.parse(item.firstSeenAt) > since).length;

    return count === 0 ? null : { count, hasMore: count === look.items.length && look.nextCursor !== null };
}

// The look as the list's only page. An article the list already had keeps its state there: it may have been marked since.
export function withNewArticles(list: ListData, look: ItemListResponse): ListData {
    const isReadHere = new Map(list.pages.flatMap((page) => page.items.map((item) => [item.id, item.isRead] as const)));
    const items = look.items.map((item) => ({ ...item, isRead: isReadHere.get(item.id) ?? item.isRead }));

    return { pages: [{ ...look, items }], pageParams: [null] };
}

export function newArticlesLabel(news: NewArticles): string {
    return `Show ${countOf(news)} New ${news.count === 1 ? 'Article' : 'Articles'}`;
}

export function newArticlesSpoken(news: NewArticles): string {
    return `${countOf(news)} new ${news.count === 1 ? 'article' : 'articles'}`;
}

function countOf({ count, hasMore }: NewArticles): string {
    return `${count.toLocaleString()}${hasMore ? '+' : ''}`;
}
