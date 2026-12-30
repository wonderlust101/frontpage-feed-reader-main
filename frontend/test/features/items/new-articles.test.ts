// What a list is missing: which articles of a later read of it are new, how they join it, and the words for them.

import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { newArticleIds, newArticles, newArticlesShown, newArticlesSpoken, waitingArticles, withNewArticles } from '../../../src/features/items/new-articles';

const AS_OF = '2026-12-27T14:00:00.000Z';
const BEFORE = '2026-12-27T13:00:00.000Z';
const AFTER = '2026-12-27T14:10:00.000Z';

function item(id: string, firstSeenAt: string, isRead = false): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: 'f-css', slug: 'css-tricks', title: 'CSS-Tricks', iconUrl: null, categoryId: 'design', health: 'active', language: null },
        title: `Article ${id}`,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: firstSeenAt,
        sortAt: firstSeenAt,
        firstSeenAt,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead,
    };
}

function page(items: ItemSummary[], nextCursor: string | null = null, asOf = AS_OF): ItemListResponse {
    return { items, nextCursor, asOf, hasPictures: null };
}

// The list's first page, read later; and, where that goes on, what came late further down.
function look(items: ItemSummary[], nextCursor: string | null = null, late?: ItemListResponse) {
    return list(page(items, nextCursor, '2026-12-27T14:15:00.000Z'), ...(late ? [late] : []));
}

function list(...pages: ItemListResponse[]) {
    return { pages, pageParams: pages.map((_, index) => (index === 0 ? null : `c${index}`)) };
}

describe('newArticles', () => {
    test('counts unread articles first seen after the list was read', () => {
        const later = look([item('n2', AFTER), item('n1', AFTER), item('a', BEFORE)]);

        expect(newArticles(list(page([item('a', BEFORE)])), later)).toEqual({ count: 2, hasMore: false });
    });

    test('nothing new is null', () => {
        expect(newArticles(list(page([item('a', BEFORE)])), look([item('a', BEFORE)]))).toBeNull();
    });

    test('leaves out one already in the list, on any loaded page', () => {
        const shown = list(page([item('a', BEFORE)], 'c1'), page([item('late', AFTER)]));

        expect(newArticles(shown, look([item('late', AFTER), item('a', BEFORE)]))).toBeNull();
    });

    test('leaves out one already read on another device', () => {
        expect(newArticles(list(page([])), look([item('n1', AFTER, true)]))).toBeNull();
    });

    // The Unread filter: rows read here left the server's page, so older unread ones took their place.
    test('leaves out older unread articles that moved up', () => {
        expect(newArticles(list(page([item('a', BEFORE, true)])), look([item('older', BEFORE)]))).toBeNull();
    });

    test('counts one whose saving began 5 s before the list was read', () => {
        expect(newArticles(list(page([])), look([item('n1', '2026-12-27T13:59:55.000Z')]))).toEqual({ count: 1, hasMore: false });
    });

    test('a whole page of new articles with more behind it has more', () => {
        const shown = list(page([item('a', BEFORE)]));

        expect(newArticles(shown, look([item('n2', AFTER), item('n1', AFTER)], 'c1'))).toEqual({ count: 2, hasMore: true });
        expect(newArticles(shown, look([item('n2', AFTER), item('n1', AFTER)]))).toEqual({ count: 2, hasMore: false });
    });

    // FRR-126: dated below everything the look read from the top.
    test('counts one that came late, and has more only when there were more of those', () => {
        const shown = list(page([item('a', BEFORE)]));
        const late = { ...item('late', AFTER), sortAt: '2026-12-01T00:00:00.000Z' };

        expect(newArticles(shown, look([item('n1', AFTER), item('a', BEFORE)], 'c1', page([late])))).toEqual({ count: 2, hasMore: false });
        expect(newArticles(shown, look([item('a', BEFORE)], 'c1', page([late], 'c2')))).toEqual({ count: 1, hasMore: true });
        expect(newArticles(shown, look([item('a', BEFORE)], 'c1', page([])))).toBeNull();
    });

    // The look reads further than a page, so that a late article doesn't fall between it and what the list has loaded.
    test('past a page of them, the count is a page and more', () => {
        const many = Array.from({ length: 41 }, (_, index) => item(`n${index}`, AFTER));

        expect(newArticles(list(page([item('a', BEFORE)])), look([...many, item('a', BEFORE)], 'c1', page([])))).toEqual({ count: 30, hasMore: true });
        expect(newArticles(list(page([item('a', BEFORE)])), look([...many.slice(11), item('a', BEFORE)], 'c1', page([])))).toEqual({ count: 30, hasMore: false });
    });

    test('how many wait is exact past a page, and not known when more came than the look read', () => {
        const many = Array.from({ length: 41 }, (_, index) => item(`n${index}`, AFTER));
        const shown = list(page([item('a', BEFORE)]));

        expect(waitingArticles(shown, look([...many, item('a', BEFORE)], 'c1', page([])))).toBe(41);
        expect(waitingArticles(shown, look(many))).toBe(41);
        expect(waitingArticles(shown, look(many, 'c1', page([item('late', AFTER)], 'c2')))).toBeNull();
    });

    // It may only be on a page not loaded yet, so there it gets no minute's grace.
    test('further down than the list is loaded, only one that came after the list was read is new', () => {
        const shown = list(page([item('a', BEFORE)], 'c1'));
        const deep = (firstSeenAt: string) => look([item('a', BEFORE), { ...item('n1', '2026-12-27T09:00:00.000Z'), firstSeenAt }], 'c9', page([]));

        expect(newArticles(shown, deep('2026-12-27T13:59:30.000Z'))).toBeNull();
        expect(newArticles(shown, deep(AFTER))).toEqual({ count: 1, hasMore: false });
    });

    test('a look from before the list was read has nothing to add', () => {
        const shown = list(page([item('a', BEFORE)]));

        expect(newArticles(shown, list(page([item('n1', AFTER), item('a', BEFORE)])))).toBeNull();
        expect(newArticles(shown, look([item('n1', AFTER), item('a', BEFORE)]))).toEqual({ count: 1, hasMore: false });
    });
});

describe('withNewArticles', () => {
    test('keeps a mark made here since the look, either way', () => {
        const shown = list(page([item('a', BEFORE, true), item('b', BEFORE)]));
        const later = look([item('n1', AFTER), item('a', BEFORE), item('b', BEFORE, true)]);

        expect(withNewArticles(shown, later).pages[0]?.items.map(({ id, isRead }) => [id, isRead])).toEqual([['n1', false], ['a', true], ['b', false]]);
    });

    // Its publisher gave it a new date, so it belongs near the top now. The old row is past where the look ends.
    test('an article far down that got a new date moves up, and is never lost', () => {
        const old = (id: string, day: string) => item(id, `2026-12-${day}T12:00:00.000Z`);
        const shown = list(page([old('d', '26'), old('c', '25')], 'c1'), page([old('b', '20'), old('moved', '19')], 'c2'));
        const later = look([{ ...item('n1', AFTER) }, { ...old('moved', '19'), sortAt: AFTER }, old('d', '26'), old('c', '25')], 'more');

        const { pages } = withNewArticles(shown, later);

        expect(pages.flatMap((entry) => entry.items.map(({ id }) => id))).toEqual(['n1', 'moved', 'd', 'c']);
        expect(pages.at(-1)?.nextCursor).toBe('more');
    });

    // Newest first, as the server sorts them.
    const at = (id: string, hour: number, isRead = false) => item(id, `2026-12-27T${String(hour).padStart(2, '0')}:00:00.000Z`, isRead);
    const ids = (data: ReturnType<typeof withNewArticles>) => data.pages.map((entry) => entry.items.map(({ id }) => id));

    test('every page loaded stays, with the new ones in their places', () => {
        const shown = list(page([at('d', 12), at('c', 10)], 'c1'), page([at('b', 8), at('a', 6)], 'c2'));
        // One was published before the list's newest, and one between the pages.
        const next = withNewArticles(shown, look([at('n3', 14), at('d', 12), at('n2', 11), at('c', 10), at('b', 8), at('n1', 7), at('a', 6), at('old', 5)], 'c9'));

        expect(ids(next)).toEqual([['n3', 'd', 'n2', 'c'], ['b', 'n1', 'a']]);
        expect(next.pageParams).toEqual(shown.pageParams);
        expect(next.pages.map((entry) => entry.nextCursor)).toEqual(['c1', 'c2']);
        expect(next.pages[0]?.asOf).toBe('2026-12-27T14:15:00.000Z');
    });

    test('one older than everything loaded waits for Load more, or ends a list with no more to load', () => {
        const old = look([at('b', 12), at('n1', 3)]);

        expect(ids(withNewArticles(list(page([at('b', 12), at('a', 6)], 'c1')), old))).toEqual([['b', 'a']]);
        expect(ids(withNewArticles(list(page([at('b', 12), at('a', 6)])), old))).toEqual([['b', 'a', 'n1']]);
    });

    test('rows that changed nothing keep their objects, so they are not drawn again', () => {
        const shown = list(page([at('b', 12)], 'c1'), page([at('a', 6)]));
        const next = withNewArticles(shown, look([at('n1', 14), at('b', 12)]));

        expect(next.pages[0]?.items[1] === shown.pages[0]?.items[0]).toBe(true);
        expect(next.pages[1] === shown.pages[1]).toBe(true);
    });

    test('a list loaded further than the look read keeps its rows, with the late ones in their places', () => {
        const shown = list(page([at('d', 12), at('c', 10)], 'c1'), page([at('b', 8), at('a', 6)], 'c2'));
        const next = withNewArticles(shown, look([at('n1', 14), at('d', 12)], 'c9', page([at('late', 7), at('later', 3)])));

        // The last is past what's loaded: Load more brings it.
        expect(ids(next)).toEqual([['n1', 'd', 'c'], ['b', 'late', 'a']]);
        expect(next.pages.map((entry) => entry.nextCursor)).toEqual(['c1', 'c2']);
    });

    // Another late one may lie past it, uncounted: marked read with the list, and never seen, had the list kept its own rows there.
    test('with more late ones than the look read, the list ends with it, and Load more goes on from there', () => {
        const shown = list(page([at('d', 12), at('c', 10)], 'c1'), page([at('b', 8), at('a', 6)], 'c2'), page([at('z', 4)], 'c3'));
        const next = withNewArticles(shown, look([at('n1', 14), at('d', 12)], 'c8', page([at('b', 8)], 'c9')));

        expect(ids(next)).toEqual([['n1', 'd', 'c'], ['b']]);
        expect(next.pages.map((entry) => entry.nextCursor)).toEqual(['c1', 'c9']);
        expect(next.pageParams).toEqual([null, 'c1']);
    });

    test('a new one further down than the list is loaded takes the list down to it, and as far as the look goes', () => {
        const shown = list(page([at('d', 12), at('c', 10)], 'c1'));
        const late = { ...at('n1', 6), firstSeenAt: AFTER };

        expect(ids(withNewArticles(shown, look([at('d', 12), at('c', 10), at('b', 8), late, at('a', 5)], 'c9')))).toEqual([['d', 'c', 'b', 'n1', 'a']]);
        expect(withNewArticles(shown, look([at('d', 12), late], 'c9')).pages[0]?.nextCursor).toBe('c9');
        expect(withNewArticles(shown, look([at('d', 12), late])).pages[0]?.nextCursor).toBeNull();
    });

    // The server orders by finer times than it sends, so two in one millisecond can come in either order.
    test('one in the same millisecond as where a list or the look ends is never lost', () => {
        const shown = list(page([at('d', 12), at('a', 8), at('b', 8)], 'c1'));

        expect(ids(withNewArticles(shown, look([at('d', 12), at('a', 8)], 'c9')))).toEqual([['d', 'a', 'b']]);
        expect(ids(withNewArticles(shown, look([at('d', 12), at('0', 8), at('a', 8), at('b', 8)], 'c9')))[0]?.toSorted()).toEqual(['0', 'a', 'b', 'd']);
    });

    // Feeds often publish on the hour: the one the look ends with, and the list's own, can share a time.
    test('nor are those of that time that the list or its next page holds, or has yet to load', () => {
        const at8 = (id: string) => at(id, 8);
        const end = page([at8('4')], 'c9');

        // The server goes 9, 7, 5, 4: the list has all but the new one, 5 on its next page.
        const whole = withNewArticles(list(page([at8('9'), at8('7')], 'c1'), page([at8('5'), at('a', 6)])), look([at8('9')], 'c8', end));

        expect(ids(whole).flat().toSorted()).toEqual(['4', '5', '7', '9']);
        expect(whole.pages.at(-1)?.nextCursor).toBe('c9');

        // Or it has yet to load 5, so it goes on from 7, not from 4.
        const next = withNewArticles(list(page([at8('9'), at8('7')], 'c1')), look([at8('9')], 'c8', end));

        expect(ids(next)).toEqual([['9', '7', '4']]);
        expect(next.pages[0]?.nextCursor).toBe('c1');
    });

    test('a list with no more to load has more once the look goes on', () => {
        const next = withNewArticles(list(page([at('b', 12)])), look([at('b', 12), at('n1', 3)], 'c9'));

        expect(ids(next)).toEqual([['b', 'n1']]);
        expect(next.pages[0]?.nextCursor).toBe('c9');
    });

    // A whole look of new ones, and more behind it: what lies between them and the list isn't known.
    test('a look that shares no article with the list, and goes on, takes its place', () => {
        const next = withNewArticles(list(page([at('b', 8)], 'c1'), page([at('a', 6)])), look([at('n2', 14), at('n1', 13)], 'c9'));

        expect(ids(next)).toEqual([['n2', 'n1']]);
        expect(next.pageParams).toEqual([null]);
        expect(next.pages[0]).toMatchObject({ nextCursor: 'c9' });
    });
});

// The rules the button rests on, played through with a server of a few articles: what it counts, and that Show and Load more
// between them bring every article once, in order, whatever had been loaded and wherever the new ones are dated.
describe('any list, any arrivals', () => {
    const PAGE = 3;
    const LOOK = 6;
    const time = (minute: number) => new Date(Date.UTC(2026, 11, 1) + minute * 60_000).toISOString();

    function play(random: () => number) {
        const pick = (upTo: number) => Math.floor(random() * upTo);
        // Few enough minutes that some articles share one; the server puts those in order by id.
        const some = (count: number, name: string, seen: string) =>
            Array.from({ length: count }, (_, index) => ({ ...item(`${pick(36).toString(36)}-${name}${index}`, seen), sortAt: time(pick(40)), isRead: random() < 0.2 }));
        const order = (articles: ItemSummary[]) => articles.toSorted((a, b) => Date.parse(b.sortAt) - Date.parse(a.sortAt) || (a.id < b.id ? 1 : -1));
        // The server's answer to `limit` articles after the one named.
        const read = (articles: ItemSummary[], cursor: string | null, limit: number, asOf: string, since?: string) => {
            const from = cursor === null ? 0 : articles.findIndex(({ id }) => id === cursor) + 1;
            const rest = articles.slice(from).filter((entry) => !since || entry.firstSeenAt > since);

            return page(rest.slice(0, limit), rest.length > limit ? rest[limit - 1]!.id : null, asOf);
        };
        const loadMore = (data: ReturnType<typeof list>, articles: ItemSummary[]) => ({
            pages: [...data.pages, read(articles, data.pages.at(-1)!.nextCursor, PAGE, AFTER)],
            pageParams: [...data.pageParams, data.pages.at(-1)!.nextCursor],
        });
        const hasMore = (data: ReturnType<typeof list>) => data.pages.at(-1)!.nextCursor !== null;
        const rows = (data: ReturnType<typeof list>) => [...new Set(data.pages.flatMap((entry) => entry.items.map(({ id }) => id)))];

        const before = order(some(pick(25), 'old', BEFORE));
        let shown = list(read(before, null, PAGE, AS_OF));

        for (let page = pick(6); page > 0 && hasMore(shown); page--)
            shown = loadMore(shown, before);

        const arrived = some(pick(16), 'new', AFTER);
        const now = order([...before, ...arrived]);
        const head = read(now, null, LOOK, '2026-12-27T14:15:00.000Z');
        const later = head.nextCursor === null ? list(head) : list(head, read(now, head.nextCursor, LOOK, '2026-12-27T14:15:01.000Z', AS_OF));
        const unread = arrived.filter(({ isRead }) => !isRead).map(({ id }) => id);

        return { shown, later, now, unread, loadMore: (data: ReturnType<typeof list>) => loadMore(data, now), hasMore, rows };
    }

    test('counts every new one, and none is lost, repeated or out of order', () => {
        // Numerical Recipes' generator: the same lists every run.
        let seed = 126;
        const random = () => (seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296) / 4_294_967_296;

        for (let round = 0; round < 3000; round++) {
            const { shown, later, now, unread, loadMore, hasMore, rows } = play(random);
            const counted = newArticleIds(shown, later);
            const waiting = waitingArticles(shown, later);
            const name = `round ${round}`;

            expect(waiting ?? unread.length, name).toBe(unread.length);
            expect(counted.every((id) => unread.includes(id)), name).toBe(true);

            let after = withNewArticles(shown, later);
            const times = after.pages.flatMap((entry) => entry.items.map((entry) => Date.parse(entry.sortAt)));

            expect(times, name).toEqual(times.toSorted((a, b) => b - a));

            // Everything down to where the list now ends is in it, so nothing new goes by unseen.
            const loaded = rows(after);
            const end = times.at(-1);

            expect(now.filter((entry) => !loaded.includes(entry.id) && (!hasMore(after) || Date.parse(entry.sortAt) > (end ?? Infinity))), name).toEqual([]);

            while (hasMore(after))
                after = loadMore(after);

            expect(rows(after).toSorted(), name).toEqual(now.map(({ id }) => id).toSorted());
        }
    });
});

test('what a screen reader hears after Show, of those Load more has yet to bring', () => {
    const six = { count: 6, hasMore: false };

    expect(newArticlesShown(six, 0)).toBe('6 new articles loaded.');
    expect(newArticlesShown(six, 1)).toBe('6 new articles, 1 further down the list.');
    expect(newArticlesShown({ count: 1, hasMore: false }, 1)).toBe('1 new article, further down the list.');
});

test('what a screen reader hears: 1, 5 and 30+', () => {
    const one = { count: 1, hasMore: false };
    const five = { count: 5, hasMore: false };
    const many = { count: 30, hasMore: true };

    expect([one, five, many].map(newArticlesSpoken)).toEqual(['1 new article', '5 new articles', '30+ new articles']);
});
