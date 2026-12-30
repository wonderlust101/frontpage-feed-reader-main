// useNewArticles: when a list on screen is missing articles, how many it says, and what Show and Dismiss do.

import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, ItemListResponse, ItemSummary } from '@frontpage/shared';
import { QueryClientProvider, useInfiniteQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { Activity, type ReactNode } from 'react';
import { useNewArticles, useWaitingArticles } from '../../../../src/app/(app)/_hooks/use-new-articles';
import { ReaderNavStoreProvider, useReaderNavStore } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { categoriesQuery } from '../../../../src/features/categories/categories-query';
import { itemsKey, itemsQuery, type ItemScope } from '../../../../src/features/items/items-query';
import { markCachedItems, markCachedLooks, markCachedScope } from '../../../../src/features/items/read-sync';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST } from '../../../helpers/reader';

withDom();

const DESIGN: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
const HOUR = 3_600_000;

let api: ApiStub;
let client: QueryClient;
let title: HTMLHeadingElement;
let scrollTo: Mock<typeof window.scrollTo>;
// Next keeps a page left behind hidden, to show it again.
let isHidden = false;
// An article opened from the list takes its page away; Back makes it anew.
let isAway = false;

beforeEach(() => {
    isHidden = false;
    isAway = false;
    api = stubApi();
    client = createQueryClient();
    scrollTo = spyOn(window, 'scrollTo').mockImplementation(() => {});
    title = document.createElement('h1');
    title.tabIndex = -1;
    document.body.append(title);
    count(232, 1);
});

afterEach(() => {
    title.remove();
    scrollTo.mockRestore();
    api.restore();
    client.clear();
});

function ago(ms: number): string {
    return new Date(Date.now() - ms).toISOString();
}

// First seen just now unless told otherwise.
function item(id: string, { seen = ago(0), isRead = false } = {}): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: 'f-css', slug: 'f-css', title: 'CSS-Tricks', iconUrl: null, categoryId: 'design', health: 'active', language: null },
        title: id,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: seen,
        sortAt: seen,
        firstSeenAt: seen,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead,
    };
}

// Asked of the clock once: a millisecond apart, the one above would be the older, and Show would drop it.
const AN_HOUR_AGO = ago(HOUR);
const A = item('a', { seen: AN_HOUR_AGO });
const B = item('b', { seen: AN_HOUR_AGO, isRead: true });

function page(items: ItemSummary[], asOf = ago(0), nextCursor: string | null = null): ItemListResponse {
    return { items, nextCursor, asOf, hasPictures: null };
}

// Seen just now, and published long before everything above.
const LATE = { ...item('late'), sortAt: ago(200 * HOUR) };

// The list on screen, read `age` ago.
function seedList(age = 5_000, unreadOnly = false, items = [A, B]) {
    client.setQueryData<InfiniteData<ItemListResponse, string | null>>(itemsKey(DESIGN, unreadOnly), { pages: [page(items, ago(age), 'more')], pageParams: [null] });
}

// What the sidebar's counts say: every article the reader has, and Design's unread ones.
function count(itemTotal: number, unread: number) {
    const list: CategoryListResponse = { ...CATEGORY_LIST, itemTotal, categories: CATEGORY_LIST.categories.map((entry) => (entry.id === 'design' ? { ...entry, unread } : entry)) };

    client.setQueryData(categoriesQuery.queryKey, list);
}

async function settle() {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
}

async function arrive(itemTotal: number, unread: number) {
    await act(async () => count(itemTotal, unread));
    await settle();
}

function Shell({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={client}>
            <FeedbackProvider>
                <ReaderNavStoreProvider>
                    <Activity mode={isHidden ? 'hidden' : 'visible'}>{!isAway && children}</Activity>
                </ReaderNavStoreProvider>
            </FeedbackProvider>
        </QueryClientProvider>
    );
}

function renderNews(unreadOnly = false) {
    const seen: (number | null)[] = [];
    const rendered = renderHook(
        () => {
            useInfiniteQuery(itemsQuery(DESIGN, null, unreadOnly));

            const control = useNewArticles(DESIGN, unreadOnly, { current: title });

            seen.push(control.news?.count ?? null);

            return { ...control, waiting: useWaitingArticles(DESIGN, unreadOnly), said: useFeedbackStore().getState, nav: useReaderNavStore().getState };
        },
        { wrapper: Shell },
    );

    const spoken = () => rendered.result.current.said().said;

    // An article and Back.
    const readOne = async () => {
        isAway = true;
        rendered.rerender();
        isAway = false;
        seen.length = 0;
        rendered.rerender();
        await settle();
    };

    return { ...rendered, readOne, seen, news: () => rendered.result.current.news, said: () => spoken().message, timesSaid: () => spoken().count };
}

function listData(unreadOnly = false) {
    return client.getQueryData<InfiniteData<ItemListResponse>>(itemsKey(DESIGN, unreadOnly));
}

function rows(unreadOnly = false) {
    return listData(unreadOnly)?.pages.flatMap((entry) => entry.items.map(({ id, isRead }) => (isRead ? `${id} read` : id)));
}

const FIVE = ['n5', 'n4', 'n3', 'n2', 'n1'].map((id) => item(id));

describe('useNewArticles', () => {
    test('the total rises: one look, and the count is said', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) });

        const { news, said } = renderNews();

        await settle();
        expect(api.requests).toHaveLength(0);

        await arrive(237, 6);
        // The file's first look, which a busy machine takes longer over than settle() waits.
        await waitFor(() => expect(news()).toEqual({ count: 5, hasMore: false }));
        expect(api.queries).toEqual(['category=design&limit=100']);
        expect(said()).toBe('5 new articles.');
    });

    // FRR-126: the look reads the list's newest 100 by date, and one that came late can be dated below them all.
    describe('an article dated below the newest 100', () => {
        async function arriveLate() {
            seedList();
            api.answer('GET', '/api/items', { body: page([...FIVE, A, B], ago(0), 'c100') }, { body: page([LATE]) });

            const rendered = renderNews();

            await arrive(238, 7);
            await waitFor(() => expect(rendered.news()).not.toBeNull());

            return rendered;
        }

        test('is counted, and asked for by when it came, from where the look ends', async () => {
            const { news, said } = await arriveLate();

            expect(news()).toEqual({ count: 6, hasMore: false });
            expect(said()).toBe('6 new articles.');

            const [, late] = api.queries.map((query) => new URLSearchParams(query));

            expect(Object.fromEntries(late!)).toEqual({ category: 'design', limit: '100', cursor: 'c100', since: listData()!.pages[0]!.asOf });
        });

        test('waits unread, so "Mark as Read" leaves it', async () => {
            expect((await arriveLate()).result.current.waiting).toBe(6);
        });

        test('Show leaves it for Load more to bring, marked new, and does not say it is loaded', async () => {
            const { news, result, said } = await arriveLate();

            await act(async () => result.current.show());
            await settle();

            expect(rows()).toEqual(['n5', 'n4', 'n3', 'n2', 'n1', 'a', 'b read']);
            expect(listData()?.pages.at(-1)?.nextCursor).toBe('more');
            expect(api.requests).toHaveLength(2);
            expect(Object.values(result.current.nav().listNews)[0]?.newIds).toContain('late');
            expect(news()).toBeNull();
            expect(said()).toBe('6 new articles, 1 further down the list.');
        });

        test('read elsewhere, it leaves the count', async () => {
            const { news } = await arriveLate();

            await act(async () => markCachedItems(client, ['late'], true));
            await settle();
            expect(news()).toEqual({ count: 5, hasMore: false });
        });
    });

    test('the total rises but nothing is new here: nothing to show', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([A, B]) });

        const { news, said } = renderNews();

        await arrive(237, 1);
        expect(news()).toBeNull();
        expect(said()).toBe('');
    });

    test('nothing unread here: no look', async () => {
        seedList();

        const { news } = renderNews();

        await arrive(237, 0);
        expect(news()).toBeNull();
        expect(api.requests).toHaveLength(0);
    });

    test('the total rises with a list just read again: no look, it has them', async () => {
        seedList();
        renderNews();

        await act(async () => {
            seedList(0, false, [...FIVE, A, B]);
            count(237, 6);
        });
        await settle();

        expect(api.requests).toHaveLength(0);
    });

    test('hidden and shown again: still there, and not said twice', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) });

        const { news, rerender, timesSaid } = renderNews();

        await arrive(233, 2);
        isHidden = true;
        rerender();
        isHidden = false;
        rerender();
        await settle();

        expect(news()?.count).toBe(1);
        expect(timesSaid()).toBe(1);
    });

    // Back from an article: the counts moved on while the list was away.
    test('a list that was already behind as it opened: one look', async () => {
        seedList(2 * 60_000);
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) });

        const { news } = renderNews();

        await settle();
        expect(news()?.count).toBe(1);
        expect(api.requests).toHaveLength(1);
    });

    test('2 more arrive: 3 becomes 5, and nothing in between', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE.slice(2), A, B]) }, { body: page([...FIVE, A, B]), held: true });

        const { news, seen, said } = renderNews();

        await arrive(235, 4);
        expect(news()?.count).toBe(3);
        seen.length = 0;
        await arrive(237, 6);
        expect(news()?.count).toBe(3);
        await act(async () => api.release());
        await settle();

        expect(news()?.count).toBe(5);
        expect(seen).not.toContain(null);
        expect(said()).toBe('5 new articles.');
    });

    test('marking an article read here changes neither the count nor what was said', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) });

        const { news } = renderNews();

        await arrive(237, 6);
        await act(async () => markCachedItems(client, ['a'], true));
        await arrive(237, 5);

        expect(news()?.count).toBe(5);
        expect(api.requests).toHaveLength(1);
    });

    test('show puts them in the list with no request, goes to the top, focuses the title and says so', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) });

        const { news, result, said } = renderNews();

        await arrive(237, 6);
        await act(async () => markCachedItems(client, ['a'], true));
        await act(async () => result.current.show());
        await settle();

        expect(rows()).toEqual(['n5', 'n4', 'n3', 'n2', 'n1', 'a read', 'b read']);
        expect(news()).toBeNull();
        expect(api.requests).toHaveLength(1);
        expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
        expect(document.activeElement === title).toBe(true);
        expect(said()).toBe('5 new articles loaded.');
    });

    test('what Show put in is marked new, there still after an article and Back, until the list is read again', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) });

        const { result, readOne } = renderNews();
        const marked = () => Object.values(result.current.nav().listNews)[0]?.newIds;

        await arrive(237, 6);
        expect(marked()).toEqual([]);
        await act(async () => result.current.show());
        await settle();
        expect(marked()).toEqual(['n5', 'n4', 'n3', 'n2', 'n1']);

        await readOne();
        expect(marked()).toHaveLength(5);
        await act(async () => seedList(-1000));
        await settle();
        expect(marked()).toEqual([]);
    });

    test('dismissed: more arrive, and there is no look, nothing to show and nothing said', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) });

        const { news, result, said } = renderNews();

        await arrive(233, 2);
        await act(async () => result.current.dismiss());
        expect(news()).toBeNull();
        expect(document.activeElement === title).toBe(true);
        expect(scrollTo).not.toHaveBeenCalled();

        await arrive(240, 9);
        expect(news()).toBeNull();
        expect(api.requests).toHaveLength(1);
        expect(said()).toBe('Dismissed until you open this list again.');
    });

    test('dismissed, an article read and Back: it stays away, and so do later arrivals', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) });

        const { result, readOne, seen, said } = renderNews();

        await arrive(233, 2);
        await act(async () => result.current.dismiss());
        await readOne();
        await arrive(240, 9);

        expect(seen.every((entry) => entry === null)).toBe(true);
        expect(api.requests).toHaveLength(1);
        expect(said()).toBe('Dismissed until you open this list again.');
    });

    test('an article read and Back: still there, not said again nor coming in again', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) });

        const { news, readOne, result, timesSaid } = renderNews();

        await arrive(233, 2);
        await readOne();

        expect(result.current.isBack).toBe(true);
        expect(news()?.count).toBe(1);
        expect(timesSaid()).toBe(1);
        expect(api.requests).toHaveLength(1);
    });

    test('dismissed, then the list is read again: the next arrivals show', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) }, { body: page([item('n2'), item('n1'), A, B], ago(-1000)) });

        const { news, result } = renderNews();

        await arrive(233, 2);
        await act(async () => result.current.dismiss());
        await act(async () => seedList(0, false, [item('n1'), A, B]));
        await settle();
        expect(api.requests).toHaveLength(1);

        await arrive(234, 3);
        expect(news()?.count).toBe(1);
    });

    test('the Unread filter has a look of its own', async () => {
        seedList(5_000, true, [A]);
        api.answer('GET', '/api/items', { body: page([item('n1'), A]) });

        const { news, result } = renderNews(true);

        await arrive(233, 2);
        expect(api.queries).toEqual(['category=design&unread=true&limit=100']);
        await act(async () => result.current.show());
        await settle();

        expect(news()).toBeNull();
        expect(rows(true)).toEqual(['n1', 'a']);
    });

    test('a look that fails shows nothing, and the next arrivals bring another', async () => {
        seedList();
        api.answer('GET', '/api/items', { status: 400, body: { error: { code: 'bad_request', message: 'No', retryable: false } } }, { body: page([item('n2'), item('n1'), A, B]) });

        const { news } = renderNews();

        await arrive(233, 2);
        expect(news()).toBeNull();
        await arrive(234, 3);
        expect(news()?.count).toBe(2);
    });

    test('a look that fails leaves the count that was there', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE.slice(2), A, B]) }, { status: 400, body: { error: { code: 'bad_request', message: 'No', retryable: false } } });

        const { news } = renderNews();

        await arrive(235, 4);
        await arrive(237, 6);

        expect(api.requests).toHaveLength(2);
        expect(news()?.count).toBe(3);
    });

    test('Show while Load more is on its way: the older page never lands on top', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) }, { body: page([item('older', { seen: ago(2 * HOUR) })]), held: true });

        const { news, result } = renderNews();

        await arrive(237, 6);
        await act(async () => void client.getQueryCache().find({ queryKey: itemsKey(DESIGN) })?.fetch(undefined, { meta: { fetchMore: { direction: 'forward' } } } as object));
        expect(client.getQueryState(itemsKey(DESIGN))?.fetchStatus).toBe('fetching');

        await act(async () => result.current.show());
        await act(async () => api.release());
        await settle();

        expect(rows()).toEqual(['n5', 'n4', 'n3', 'n2', 'n1', 'a', 'b read']);
        expect(news()).toBeNull();
    });

    // Another tab, or another list here.
    test('read elsewhere: they leave the count, and Show brings them in read', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) });

        const { news, result, timesSaid } = renderNews();

        await arrive(237, 6);
        await act(async () => markCachedItems(client, ['n1', 'n2'], true));
        await arrive(237, 4);
        expect(news()?.count).toBe(3);
        expect(timesSaid()).toBe(1);

        await act(async () => result.current.show());
        expect(rows()).toEqual(['n5', 'n4', 'n3', 'n2 read', 'n1 read', 'a', 'b read']);
    });

    test('all of them read elsewhere, then as many more arrive: these are said, and come in, as the first were', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) }, { body: page([item('n2'), item('n1', { isRead: true }), A, B]) });

        const { news, result, timesSaid } = renderNews();

        await arrive(233, 2);
        await act(async () => markCachedItems(client, ['n1'], true));
        await arrive(233, 1);
        expect(news()).toBeNull();
        expect(result.current.isBack).toBe(false);

        await arrive(234, 2);
        expect(news()?.count).toBe(1);
        expect(timesSaid()).toBe(2);
    });

    // From a sidebar menu: the server marks all it has, the new ones too.
    test('their list marked read by the server: those it had are news no more', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('later', { seen: ago(-60_000) }), ...FIVE, A, B]) });

        const { news, result } = renderNews();

        await arrive(238, 7);
        expect(news()?.count).toBe(6);
        await act(async () => markCachedLooks(client, { kind: 'feed', id: 'f-css' }, ago(-30_000)));
        await settle();

        expect(news()?.count).toBe(1);
        expect(result.current.waiting).toBe(1);
    });

    test('a look that failed: how many wait is not known', async () => {
        seedList();
        api.answer('GET', '/api/items', { status: 400, body: { error: { code: 'bad_request', message: 'No', retryable: false } } });

        const { result } = renderNews();

        expect(result.current.waiting).toBe(0);
        await arrive(237, 6);
        expect(result.current.waiting).toBeNull();
    });

    test('shown twice, both lots are new until read', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([item('n1'), A, B]) }, { body: page([item('n2', { seen: ago(-2000) }), item('n1'), A, B], ago(-3000)) });

        const { result } = renderNews();

        await arrive(233, 2);
        await act(async () => result.current.show());
        await settle();
        await arrive(234, 3);
        await act(async () => result.current.show());
        await settle();

        expect(Object.values(result.current.nav().listNews)[0]?.newIds).toEqual(['n2', 'n1']);
    });

    test('everything marked read elsewhere: nothing to show', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) });

        const { news } = renderNews();

        await arrive(237, 6);
        await act(async () => markCachedScope(client, DESIGN));
        await arrive(237, 0);

        expect(news()).toBeNull();
    });

    // A feed left on another device: what arrived is hidden in the smaller total.
    test('the total falls: a look says what arrived meanwhile, and later arrivals count from there', async () => {
        seedList();
        api.answer('GET', '/api/items', { body: page([A, B]) }, { body: page([...FIVE, A, B]) });

        const { news } = renderNews();

        await arrive(182, 1);
        expect(news()).toBeNull();
        await arrive(187, 6);

        expect(news()?.count).toBe(5);
        expect(api.requests).toHaveLength(2);
    });

    // Opened from a link, which reads it again.
    test('while the list itself is being read again, nothing shows and nothing is said', async () => {
        seedList(2 * 60_000);
        count(237, 6);
        api.answer('GET', '/api/items', { body: page([...FIVE, A, B]) }, { body: page([...FIVE, A, B]), held: true });

        const { news, said, seen } = renderNews();

        await act(async () => void client.refetchQueries({ queryKey: itemsKey(DESIGN) }));
        await settle();
        expect(api.requests).toHaveLength(2);
        await act(async () => api.release());
        await settle();

        expect(news()).toBeNull();
        expect(seen.every((entry) => entry === null)).toBe(true);
        expect(said()).toBe('');
    });

    test('a look older than the list has nothing to add', async () => {
        seedList(5_000, true, [A]);
        api.answer('GET', '/api/items', { body: page([item('n1'), A]) });

        const { news } = renderNews(true);

        await arrive(233, 2);
        expect(news()?.count).toBe(1);
        // Read elsewhere meanwhile, so the Unread filter leaves it out.
        await act(async () => seedList(-1, true, [A]));
        await settle();

        expect(news()).toBeNull();
    });
});
