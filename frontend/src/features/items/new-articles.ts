// What a list on screen is missing: how many articles of a later read of its start ("the look") are new to it, those
// taking their places in the list, and the words for it.

import { ITEM_PAGE_SIZE, type ItemListResponse, type ItemSummary } from '@frontpage/shared';
import type { ListData } from './read-state';

// The count stops at a page of them. `hasMore`: there are more than it says.
export interface NewArticles { count: number; hasMore: boolean }

// An article's `firstSeenAt` is when its saving began, so one being saved as the list was read says a moment before.
const SAVING_MS = 60_000;

// null when there are none.
export function newArticles(list: ListData, look: ItemListResponse): NewArticles | null {
    const count = newArticleIds(list, look).length;

    return count === 0 ? null : { count: Math.min(count, ITEM_PAGE_SIZE), hasMore: count > ITEM_PAGE_SIZE || goesOn(count, look) };
}

// How many there are. null: not known, as the look is new to its end and there is more after it.
export function waitingArticles(list: ListData, look: ItemListResponse): number | null {
    const count = newArticleIds(list, look).length;

    return goesOn(count, look) ? null : count;
}

function goesOn(count: number, look: ItemListResponse): boolean {
    return count === look.items.length && look.nextCursor !== null;
}

// New: unread, not in the list, and first seen since it was read. An older unread one can move up (the Unread filter), and
// isn't. None in a look from before the list was read.
export function newArticleIds(list: ListData, look: ItemListResponse): string[] {
    const asOf = list.pages[0]?.asOf;

    if (asOf === undefined || Date.parse(look.asOf) <= Date.parse(asOf))
        return [];

    const shown = shownIds(list);
    // Further down than the list is loaded, one saved as it was read may only be on a page to come: no minute's grace there.
    const since = (item: ItemSummary) => Date.parse(asOf) - (isPastLoaded(item, list) ? 0 : SAVING_MS);

    return look.items.filter((item) => !item.isRead && !shown.has(item.id) && Date.parse(item.firstSeenAt) > since(item)).map((item) => item.id);
}

// The list with the look's articles in their places. What the list had stays, as it is there: it may have been marked since.
// A new one further down than the list is loaded takes it as far as the look goes, so that every one counted is put in.
// A list loaded further than the look reads ends with it, and Load more goes on from there: past it there may be late
// articles nobody has counted, which "Mark as read" would then mark unseen.
export function withNewArticles(list: ListData, look: ItemListResponse): ListData {
    const shown = shownIds(list);
    const end = look.nextCursor === null ? undefined : look.items.at(-1);
    const pages: ItemListResponse[] = [];
    const newIds = new Set(newArticleIds(list, look));
    const goesDeeper = look.items.some((item) => newIds.has(item.id) && isPastLoaded(item, list));
    // A row past the look's end is cut below: its article counts as not shown, as a new date may have moved it into the look.
    const cut = new Set(list.pages.flatMap((page) => page.items).filter((item) => end && isOlder(item, end)).map((item) => item.id));
    let added = look.items.filter((item) => !shown.has(item.id) || cut.has(item.id));

    for (const page of list.pages) {
        const last = page.items.at(-1);
        // One past a page's last article belongs to the next page; past the last page's, Load more brings it.
        const takesRest = page.nextCursor === null || (goesDeeper && page === list.pages.at(-1));
        const here = added.filter((item) => takesRest || (last !== undefined && !isOlder(item, last)));

        if (end && (takesRest || (last !== undefined && !isOlder(end, last)))) {
            pages.push({ ...page, items: merged(page.items, here).filter((item) => !isOlder(item, end)), nextCursor: look.nextCursor });
            break;
        }

        pages.push(here.length === 0 ? page : { ...page, items: merged(page.items, here), nextCursor: takesRest ? null : page.nextCursor });
        added = added.filter((item) => !here.includes(item));
    }

    return { pages: pages.map((page, index) => (index === 0 ? { ...page, asOf: look.asOf } : page)), pageParams: list.pageParams.slice(0, pages.length) };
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

function isPastLoaded(item: ItemSummary, list: ListData): boolean {
    const page = list.pages.at(-1);
    const last = page?.items.at(-1);

    return page !== undefined && page.nextCursor !== null && last !== undefined && isOlder(item, last);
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

// By time alone: the server orders by finer times than it sends, so which of two in the same millisecond comes first can't
// be told. Kept where it may belong, one comes again with Load more, and the list drops a repeat (itemsQuery).
function isOlder(a: ItemSummary, b: ItemSummary): boolean {
    return Date.parse(a.sortAt) < Date.parse(b.sortAt);
}

// The server's order.
function byNewest(a: ItemSummary, b: ItemSummary): number {
    return Date.parse(b.sortAt) - Date.parse(a.sortAt) || (a.id < b.id ? 1 : -1);
}
