// What a list on screen is missing: how many articles of a later read of its first page ("the look") are new to it, those
// taking their places in the list, and the words for it.

import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import type { ListData } from './read-state';

// `hasMore`: the whole look is new and there are more behind it, so the count is only where it starts.
export interface NewArticles { count: number; hasMore: boolean }

// An article's `firstSeenAt` is when its saving began, so one being saved as the list was read says a moment before.
const SAVING_MS = 60_000;

// null when there are none.
export function newArticles(list: ListData, look: ItemListResponse): NewArticles | null {
    const count = newArticleIds(list, look).length;

    return count === 0 ? null : { count, hasMore: count === look.items.length && look.nextCursor !== null };
}

// New: unread, not in the list, and first seen since it was read. An older unread one can move up (the Unread filter), and
// isn't. None in a look from before the list was read.
export function newArticleIds(list: ListData, look: ItemListResponse): string[] {
    const asOf = list.pages[0]?.asOf;

    if (asOf === undefined || Date.parse(look.asOf) <= Date.parse(asOf))
        return [];

    const since = Date.parse(asOf) - SAVING_MS;
    const shown = shownIds(list);

    return look.items.filter((item) => !item.isRead && !shown.has(item.id) && Date.parse(item.firstSeenAt) > since).map((item) => item.id);
}

// The list with the look's articles in their places. Every page loaded stays, and so does what the list had, as it is there:
// it may have been marked since. The look alone when it shares no article with the list and goes on: what lies between
// the two isn't known.
export function withNewArticles(list: ListData, look: ItemListResponse): ListData {
    const shown = shownIds(list);

    if (look.nextCursor !== null && !look.items.some((item) => shown.has(item.id)))
        return { pages: [look], pageParams: [null] };

    let added = look.items.filter((item) => !shown.has(item.id));
    const pages = list.pages.map((page) => {
        const last = page.items.at(-1);
        // One past a page's last article belongs to the next page; past the last page's, Load more brings it.
        const here = added.filter((item) => page.nextCursor === null || (last !== undefined && byNewest(item, last) < 0));

        if (here.length === 0)
            return page;

        added = added.filter((item) => !here.includes(item));

        return { ...page, items: merged(page.items, here) };
    });

    return { ...list, pages: pages.map((page, index) => (index === 0 ? { ...page, asOf: look.asOf } : page)) };
}

export function newArticlesCount({ count, hasMore }: NewArticles): string {
    return `${count.toLocaleString()}${hasMore ? '+' : ''}`;
}

export function newArticlesLabel(news: NewArticles): string {
    return `Show ${newArticlesCount(news)} New ${news.count === 1 ? 'Article' : 'Articles'}`;
}

export function newArticlesSpoken(news: NewArticles): string {
    return `${newArticlesCount(news)} new ${news.count === 1 ? 'article' : 'articles'}`;
}

function shownIds(list: ListData): Set<string> {
    return new Set(list.pages.flatMap((page) => page.items.map((item) => item.id)));
}

// Both come in the server's order, so neither is sorted again: rows on screen never change places.
function merged(rows: ItemSummary[], added: ItemSummary[]): ItemSummary[] {
    const waiting = [...added];

    return [
        ...rows.flatMap((row) => {
            const next = waiting.findIndex((item) => byNewest(item, row) > 0);

            return [...waiting.splice(0, next === -1 ? waiting.length : next), row];
        }),
        ...waiting,
    ];
}

// The server's order.
function byNewest(a: ItemSummary, b: ItemSummary): number {
    return Date.parse(b.sortAt) - Date.parse(a.sortAt) || (a.id < b.id ? 1 : -1);
}
