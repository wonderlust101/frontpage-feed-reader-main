// Read and unread as the shell uses them: every cached list, article and count changes at once, the answer's counts
// settle the sidebar, failures put things back with Try again, and mark all offers Undo.

import { withDom } from '../../../helpers/dom';
import type { FeedItemCount, ItemListResponse, ItemSummary, MarkAllReadResponse, ReadUndo } from '@frontpage/shared';
import { QueryObserver, type InfiniteData } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { itemsKey } from '../../../../src/features/items/items-query';
import { newItemsKey } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub, type StubAnswer } from '../../../helpers/api';
import { MESSAGE_WINDOW_MS, UNDO_WINDOW_MS } from '../../../../src/components/feedback/toast-queue';
import { CATEGORY_LIST, renderReaderLibrary, shownToast, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const MARKED: MarkAllReadResponse = { asOf: '2026-12-03T10:00:00.000Z', undo: { asOf: '2026-12-03T10:00:00.000Z', cutoffs: [], marks: [] } as unknown as ReadUndo, counts: { feeds: [] } };

const FAILED = { status: 503, body: { error: { code: 'internal_error', message: '', retryable: true } } };

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

function article(id: string, feedId: string, categoryId: string | null, isRead = false): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: feedId, title: feedId, slug: feedId, iconUrl: null, categoryId, health: 'active', language: null },
        title: `Article ${id}`,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: '2026-12-01T00:00:00.000Z',
        firstSeenAt: '2026-12-01T00:00:00.000Z',
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead,
    };
}

const ONE = article('1', 'f-css', 'design');
const TWO = article('2', 'f-css', 'design');

function count(feedId: string, categoryId: string | null, unread: number): FeedItemCount {
    return { feedId, categoryId, items: 10, unread };
}

// Design's list cached with ONE and TWO unread, first read at `asOf`.
function seedList(client: ReturnType<typeof renderReaderLibrary>['client'], asOf = '2026-12-01T09:00:00.000Z', items = [ONE, TWO]) {
    client.setQueryData<InfiniteData<ItemListResponse, string | null>>(itemsKey({ kind: 'category', id: 'design' }), {
        pages: [{ items, nextCursor: null, asOf, hasPictures: null }],
        pageParams: [null],
    });
}

function readStates(client: ReturnType<typeof renderReaderLibrary>['client']): boolean[] {
    return client.getQueryData<InfiniteData<ItemListResponse>>(itemsKey({ kind: 'category', id: 'design' }))?.pages[0]?.items.map((item) => item.isRead) ?? [];
}

describe('setRead', () => {
    test('marks the rows and moves the counts before the server answers, then takes its counts', async () => {
        api.answer('PUT', '/api/items/read', { held: true, body: { updated: ['1'], counts: { feeds: [count('f-css', 'design', 0)] } } });

        const { result, client } = renderReaderLibrary();

        seedList(client);
        act(() => void result.current.setRead([ONE], true));

        await waitFor(() => expect(readStates(client)).toEqual([true, false]));
        expect(result.current.categories.state.categories[0]?.unread).toBe(2);
        expect(api.requests.at(-1)?.body).toEqual({ itemIds: ['1'], isRead: true });

        await act(async () => api.release());
        await waitFor(() => expect(result.current.categories.state.unreadTotal).toBe(2));
        expect(result.current.categories.state.categories[0]?.unread).toBe(1);
    });

    describe('two marks in a row', () => {
        const unread = (library: ReturnType<typeof renderReaderLibrary>) => library.result.current.categories.state.categories[0]?.unread;

        // Design has 3 unread: 2 in CSS-Tricks, 1 in UX Collective.
        async function markBoth(second: StubAnswer) {
            api.answer('PUT', '/api/items/read', { held: true, body: { updated: ['1'], counts: { feeds: [count('f-css', 'design', 1)] } } }, { held: true, ...second });

            const library = renderReaderLibrary();

            seedList(library.client);
            await act(async () => void library.result.current.setRead([ONE], true));
            await act(async () => void library.result.current.setRead([TWO], true));
            await waitFor(() => expect(unread(library)).toBe(1));
            await act(async () => api.releaseNext());
            await waitFor(() => expect(api.requests).toHaveLength(2));

            return library;
        }

        test('the first answer doesn’t bring back what the second has taken off', async () => {
            const library = await markBoth({ body: { updated: ['2'], counts: { feeds: [count('f-css', 'design', 0)] } } });

            expect(unread(library)).toBe(1);
            await act(async () => api.releaseNext());
            await waitFor(() => expect(library.client.isMutating()).toBe(0));
            expect(unread(library)).toBe(1);
        });

        test('the second refused, the count is what the server has', async () => {
            const library = await markBoth(FAILED);

            await act(async () => api.releaseNext());
            await waitFor(() => expect(shownToast()?.tone).toBe('error'));
            expect(unread(library)).toBe(2);
        });

        test('one of another feed still settles on its own count', async () => {
            const OTHER = article('3', 'f-ux', 'design');

            api.answer('PUT', '/api/items/read', { held: true, body: { updated: ['1'], counts: { feeds: [count('f-css', 'design', 7)] } } }, { held: true, body: { updated: ['3'], counts: { feeds: [count('f-ux', 'design', 0)] } } });

            const library = renderReaderLibrary();

            await act(async () => void library.result.current.setRead([ONE], true));
            await act(async () => void library.result.current.setRead([OTHER], true));
            await act(async () => api.releaseNext());

            // The server's 7 in CSS-Tricks, and none in UX Collective by this tab's guess.
            await waitFor(() => expect(unread(library)).toBe(7));
            await act(async () => api.releaseNext());
        });
    });

    test('an article already in that state sends nothing', async () => {
        const { result } = renderReaderLibrary();

        expect(await result.current.setRead([{ ...ONE, isRead: true }], true)).toBe(true);
        expect(api.requests).toEqual([]);
    });

    test('a failure puts the rows and counts back and offers Try again', async () => {
        api.answer('PUT', '/api/items/read', FAILED);

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void (await result.current.setRead([ONE], true)));

        expect(readStates(client)).toEqual([false, false]);
        expect(result.current.categories.state.categories[0]?.unread).toBe(3);
        expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Couldn’t mark as read', name: 'Article 1' });
        expect(shownToast()?.onRetry).toBeFunction();
    });

    test('an article the server skipped (pruned or unfollowed) goes back', async () => {
        api.answer('PUT', '/api/items/read', { body: { updated: ['1'], counts: { feeds: [count('f-css', 'design', 1)] } } });

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void (await result.current.setRead([ONE, TWO], true)));

        expect(readStates(client)).toEqual([true, false]);
    });

    test('two quick presses on one article are sent in order and end on the last', async () => {
        api.answer('PUT', '/api/items/read', { held: true, body: { updated: ['1'], counts: { feeds: [count('f-css', 'design', 1)] } } });
        api.answer('PUT', '/api/items/read', { body: { updated: ['1'], counts: { feeds: [count('f-css', 'design', 2)] } } });

        const { result, client } = renderReaderLibrary();

        seedList(client);
        act(() => void result.current.setRead([ONE], true));
        act(() => void result.current.setRead([{ ...ONE, isRead: true }], false));
        // The second waits for the first, still held.
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(api.requests).toHaveLength(1);
        await act(async () => api.release());

        await waitFor(() => expect(api.requests.map((request) => request.body)).toEqual([{ itemIds: ['1'], isRead: true }, { itemIds: ['1'], isRead: false }]));
        await waitFor(() => expect(readStates(client)).toEqual([false, false]));
    });

    test('the first answer doesn’t lay its read over the newer press, still on its way', async () => {
        api.answer('PUT', '/api/items/read', { held: true, body: { updated: ['1', '2'], counts: { feeds: [] } } }, { held: true, body: { updated: ['1'], counts: { feeds: [] } } });

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void result.current.setRead([ONE, TWO], true));
        await act(async () => void result.current.setRead([{ ...ONE, isRead: true }], false));
        await act(async () => api.releaseNext());
        await waitFor(() => expect(api.requests).toHaveLength(2));

        expect(readStates(client)).toEqual([false, true]);
        await act(async () => api.releaseNext());
        expect(readStates(client)).toEqual([false, true]);
    });

    test('two presses on one article that are both refused leave it as the server has it', async () => {
        api.answer('PUT', '/api/items/read', { held: true, ...FAILED }, FAILED);

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void result.current.setRead([ONE], true));
        await act(async () => void result.current.setRead([{ ...ONE, isRead: true }], false));
        await act(async () => api.release());

        await waitFor(() => expect(api.requests).toHaveLength(2));
        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(readStates(client)).toEqual([false, false]);
    });

    test('a refused press leaves the row to a newer one, still on its way', async () => {
        const saved = { body: { updated: ['1'], counts: { feeds: [] } } };

        api.answer('PUT', '/api/items/read', { held: true, ...FAILED }, { held: true, ...saved }, saved);

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void result.current.setRead([ONE], true));
        await act(async () => void result.current.setRead([{ ...ONE, isRead: true }], false));
        await act(async () => void result.current.setRead([ONE], true));
        await act(async () => api.releaseNext());

        await waitFor(() => expect(api.requests).toHaveLength(2));
        expect(readStates(client)).toEqual([true, false]);

        await act(async () => api.releaseNext());
        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(readStates(client)).toEqual([true, false]);
    });

    test('more than 100 articles go in batches of 100', async () => {
        const many = Array.from({ length: 101 }, (_, index) => article(`m${index}`, 'f-css', 'design'));

        api.answer('PUT', '/api/items/read', { body: { updated: many.slice(0, 100).map((item) => item.id), counts: { feeds: [] } } }, { body: { updated: ['m100'], counts: { feeds: [] } } });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.setRead(many, true)));

        expect(api.requests.map((request) => (request.body as { itemIds: string[] }).itemIds.length)).toEqual([100, 1]);
    });
});

describe('markAllRead', () => {
    // What arrived since the list was read stays unread. How many were marked is what the button said, not what the counts
    // make of it: more may have arrived since they were read.
    test.each([
        [0, 3, 'Everything in Design'],
        [5, 1, '1 article in Design'],
        [5, 2, '2 articles in Design'],
        [5, null, 'Articles shown in Design'],
        [5, undefined, 'Articles shown in Design'],
    ])('with %i still unread, and %p to mark, the toast says %s', async (left, marking, name) => {
        api.answer('POST', '/api/items/mark-all-read', { body: { ...MARKED, counts: { feeds: [count('f-css', 'design', left)] } } });

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void (await result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design', undefined, marking)));

        expect(shownToast()).toMatchObject({ lead: 'Marked as read', name });
    });

    test('the articles waiting behind another list\'s button are marked too, those the server had', async () => {
        const looks = newItemsKey({ kind: 'all' }, false, 232);

        api.answer('POST', '/api/items/mark-all-read', { body: { ...MARKED, asOf: '2026-12-03T10:00:00.000Z' } });

        const { result, client } = renderReaderLibrary();
        const late = { ...TWO, firstSeenAt: '2026-12-03T10:00:01.000Z' };

        client.setQueryData<InfiniteData<ItemListResponse>>(looks, { pages: [{ items: [ONE, late, article('3', 'f-misc', null)], nextCursor: null, asOf: '2026-12-03T10:01:00.000Z', hasPictures: null }], pageParams: [null] });
        await act(async () => void (await result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design')));

        expect(client.getQueryData<InfiniteData<ItemListResponse>>(looks)?.pages[0]?.items.map((item) => item.isRead)).toEqual([true, false, false]);
    });

    // The other side of the Unread filter stays cached for a while, read at another time.
    test("sends the time of the list on screen, not another one's", async () => {
        const design = { kind: 'category', id: 'design' } as const;

        api.answer('POST', '/api/items/mark-all-read', { body: MARKED });

        const { result, client } = renderReaderLibrary();

        seedList(client, '2026-12-01T09:00:00.000Z');
        client.setQueryData<InfiniteData<ItemListResponse, string | null>>(itemsKey(design, true), { pages: [{ items: [ONE, TWO], nextCursor: null, asOf: '2026-12-01T09:04:00.000Z', hasPictures: null }], pageParams: [null] });

        const leave = new QueryObserver(client, { queryKey: itemsKey(design, true), queryFn: () => null, staleTime: Infinity }).subscribe(() => {});

        await act(async () => void (await result.current.markAllRead(design, 'Design')));
        leave();

        expect(api.requests.at(-1)?.body).toEqual({ category: 'design', asOf: '2026-12-01T09:04:00.000Z' });
    });

    test("marks the list's rows, sends the first page's time, takes the answer's counts and offers Undo", async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: { ...MARKED, counts: { feeds: [count('f-css', 'design', 0)] } } });

        const { result, client } = renderReaderLibrary();

        seedList(client, '2026-12-01T09:00:00.000Z');
        await act(async () => void (await result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design')));

        expect(api.requests.at(-1)?.body).toEqual({ category: 'design', asOf: '2026-12-01T09:00:00.000Z' });
        expect(readStates(client)).toEqual([true, true]);
        await waitFor(() => expect(result.current.categories.state.categories[0]?.unread).toBe(1));
        expect(shownToast()).toMatchObject({ lead: 'Marked as read', name: 'Everything in Design', windowMs: UNDO_WINDOW_MS });
        expect(shownToast()?.onUndo).toBeFunction();
        expect(api.requests.some((request) => request.method === 'GET')).toBe(false);
    });

    // The button stays until the answer is in: a second press used to be answered "nothing changed", whose Undo took the
    // place of the first one's.
    test('pressed twice, it is marked once, and its Undo still brings everything back', async () => {
        const undo = { asOf: MARKED.asOf, cutoffs: [{ feedId: 'f-css', readCutoff: null }], marks: [] } satisfies ReadUndo;

        api.answer('POST', '/api/items/mark-all-read', { held: true, body: { ...MARKED, undo } }, { body: MARKED });

        const { result, client } = renderReaderLibrary();
        const answers: boolean[] = [];
        const press = () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design').then((saved) => answers.push(saved));

        seedList(client);
        await act(async () => press());
        await act(async () => press());
        await act(async () => api.release());

        expect(answers).toEqual([true, true]);
        expect(api.requests).toHaveLength(1);

        api.answer('POST', '/api/items/mark-all-read/undo', { body: { counts: { feeds: [] } } });
        await act(async () => shownToast()?.onUndo?.());
        expect(api.requests.find(({ path }) => path.endsWith('/undo'))?.body).toEqual(undo);

        // Once it has ended, the same list can be marked again.
        await act(async () => press());
        expect(api.requests.filter(({ path }) => path === '/api/items/mark-all-read')).toHaveLength(2);
    });

    test('another list can be marked while one is on its way', async () => {
        api.answer('POST', '/api/items/mark-all-read', { held: true, body: MARKED }, { body: MARKED });

        const { result } = renderReaderLibrary();

        await act(async () => {
            void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design');
            void result.current.markAllRead({ kind: 'feed', id: 'f-css' }, 'CSS-Tricks');
        });
        await act(async () => api.release());

        await waitFor(() => expect(api.requests.map(({ body }) => body)).toMatchObject([{ category: 'design' }, { feed: 'f-css' }]));
    });

    test('everything (All Items) sends no scope, and no time when no list is cached', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: MARKED });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.markAllRead({ kind: 'all' }, 'Front Page')));

        expect(api.requests.at(-1)?.body).toEqual({});
    });

    test('Undo pressed in the toast hands focus back; Ctrl/Cmd+Z with focus on another control leaves it', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: MARKED }, { body: MARKED });
        api.answer('POST', '/api/items/mark-all-read/undo', { body: { counts: { feeds: [] } } }, { body: { counts: { feeds: [] } } });
        api.answer('GET', '/api/items', { body: { items: [], nextCursor: null, asOf: '2026-12-03T10:00:00.000Z' } });

        const { result } = renderReaderLibrary();
        const refocused: string[] = [];
        const toast = document.createElement('div');

        const elsewhere = document.createElement('button');

        toast.className = 'toast';
        toast.innerHTML = '<button type="button">Undo</button>';
        document.body.append(toast, elsewhere);

        try {
            await act(async () => void (await result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design', () => void refocused.push('in toast'))));
            toast.querySelector('button')?.focus();
            await act(async () => shownToast()?.onUndo?.());
            expect(refocused).toEqual(['in toast']);

            await act(async () => void (await result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design', () => void refocused.push('elsewhere'))));
            elsewhere.focus();
            await act(async () => shownToast()?.onUndo?.());
            expect(refocused).toEqual(['in toast']);
        } finally {
            toast.remove();
            elsewhere.remove();
        }
    });

    describe('Undo', () => {
        const DESIGN = { kind: 'category', id: 'design' } as const;

        async function markDesign() {
            api.answer('POST', '/api/items/mark-all-read', { body: MARKED });

            const library = renderReaderLibrary();

            seedList(library.client);
            await act(async () => void (await library.result.current.markAllRead(DESIGN, 'Design')));

            return library;
        }

        const undone = () => api.requests.filter((request) => request.path.endsWith('/undo')).map((request) => request.body);

        test('sends back what the answer said to undo, takes its counts, and has the list read again', async () => {
            const { result, client } = await markDesign();

            api.answer('POST', '/api/items/mark-all-read/undo', { body: { counts: { feeds: [count('f-css', 'design', 7)] } } });
            await act(async () => shownToast()?.onUndo?.());

            // The 7, and the one of Design's other feed.
            await waitFor(() => expect(result.current.categories.state.categories.find((category) => category.id === 'design')?.unread).toBe(8));
            expect(undone()).toEqual([MARKED.undo]);
            // Which articles came back unread can't be told from the answer.
            expect(client.getQueryState(itemsKey(DESIGN))?.isInvalidated).toBe(true);
        });

        test('refused, it says so, and Try Again sends the same', async () => {
            await markDesign();
            api.answer('POST', '/api/items/mark-all-read/undo', FAILED, { body: { counts: { feeds: [] } } });
            await act(async () => shownToast()?.onUndo?.());

            expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Couldn’t bring back unread', name: 'Design' });

            await act(async () => shownToast()?.onRetry?.());
            await waitFor(() => expect(undone()).toEqual([MARKED.undo, MARKED.undo]));
        });
    });

    test('a change too big to undo has no Undo', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: { ...MARKED, undo: null } });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design')));

        expect(shownToast()).toMatchObject({ message: 'This one was too big to undo.', windowMs: MESSAGE_WINDOW_MS });
        expect(shownToast()?.onUndo).toBeUndefined();
    });

    test.each([
        [{ kind: 'category', id: 'design' }, 'category_not_found', 'Looks like that category was deleted in another tab.'],
        [{ kind: 'feed', id: 'f-css' }, 'feed_not_found', 'Looks like a feed was removed in another tab.'],
    ] as const)('a list that is gone says so, and both lists of the sidebar are read again (%o)', async (scope, code, message) => {
        api.answer('POST', '/api/items/mark-all-read', { status: 404, body: { error: { code, message: '', retryable: false } } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.markAllRead(scope, 'Design')));

        expect(shownToast()?.message).toBe(message);
        await waitFor(() => expect(api.requests.filter((request) => request.method === 'GET').map((request) => request.path).sort()).toEqual(['/api/categories', '/api/subscriptions']));
    });

    test('a failure offers Try again', async () => {
        api.answer('POST', '/api/items/mark-all-read', FAILED);

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.markAllRead({ kind: 'feed', id: 'f-css' }, 'CSS-Tricks')));

        expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Couldn’t mark as read', name: 'Everything in CSS-Tricks' });
        expect(shownToast()?.onRetry).toBeFunction();
    });

    test('a failure brings back what was unread at once, though the lists can’t be read again', async () => {
        api.answer('POST', '/api/items/mark-all-read', { held: true, ...FAILED });
        api.answer('GET', '/api/items', FAILED);

        const { result, client } = renderReaderLibrary();

        seedList(client, undefined, [ONE, { ...TWO, isRead: true }]);
        await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
        expect(readStates(client)).toEqual([true, true]);

        await act(async () => api.release());
        await waitFor(() => expect(shownToast()?.tone).toBe('error'));
        expect(readStates(client)).toEqual([false, true]);
    });

    test('the answer to a “Mark unread” pressed before it changes nothing', async () => {
        api.answer('PUT', '/api/items/read', { held: true, body: { updated: ['1'], counts: { feeds: [] } } });
        api.answer('POST', '/api/items/mark-all-read', { held: true, body: MARKED });

        const { result, client } = renderReaderLibrary();

        seedList(client, undefined, [{ ...ONE, isRead: true }, TWO]);
        await act(async () => void result.current.setRead([{ ...ONE, isRead: true }], false));
        await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
        expect(readStates(client)).toEqual([true, true]);

        await act(async () => api.releaseNext());
        await waitFor(() => expect(api.requests).toHaveLength(2));
        expect(readStates(client)).toEqual([true, true]);
        await act(async () => api.releaseNext());
    });

    // Opened at once, the list is read from before the mark was saved.
    test('a list that comes while it is saved is marked too, but not what the reader marks unread meanwhile, nor what came later', async () => {
        const later = { ...article('3', 'f-css', 'design'), firstSeenAt: '2026-12-03T11:00:00.000Z' };

        const saved = { body: { updated: ['1'], counts: { feeds: [] } } };

        api.answer('POST', '/api/items/mark-all-read', { held: true, body: MARKED });
        api.answer('PUT', '/api/items/read', { held: true, ...saved }, saved);

        const { result, client } = renderReaderLibrary();

        await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
        seedList(client, undefined, [ONE, TWO, later]);
        // Read and then unread: the last press counts.
        await act(async () => void result.current.setRead([ONE], true));
        await act(async () => void result.current.setRead([{ ...ONE, isRead: true }], false));
        await act(async () => api.release('/api/items/mark-all-read'));

        await waitFor(() => expect(shownToast()?.lead).toStartWith('Marked'));
        expect(readStates(client)).toEqual([false, true, false]);
        await act(async () => api.release());
        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(readStates(client)).toEqual([false, true, false]);
    });

    describe('between presses on one article', () => {
        const unread = { body: { updated: ['1'], counts: { feeds: [] } } };
        const READ_ONE = { ...ONE, isRead: true };

        test('saved, it is what a refused press after it goes back to', async () => {
            api.answer('PUT', '/api/items/read', { held: true, ...unread }, FAILED);
            api.answer('POST', '/api/items/mark-all-read', { body: MARKED });

            const { result, client } = renderReaderLibrary();

            seedList(client, undefined, [READ_ONE, TWO]);
            await act(async () => void result.current.setRead([READ_ONE], false));
            await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
            await act(async () => void result.current.setRead([READ_ONE], false));
            await act(async () => api.release());

            await waitFor(() => expect(api.requests).toHaveLength(3));
            await waitFor(() => expect(client.isMutating()).toBe(0));
            expect(readStates(client)).toEqual([true, true]);
        });

        test('refused too, the article is as it was before both', async () => {
            api.answer('POST', '/api/items/mark-all-read', { held: true, ...FAILED });
            api.answer('PUT', '/api/items/read', FAILED);

            const { result, client } = renderReaderLibrary();

            seedList(client);
            await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
            await act(async () => void result.current.setRead([READ_ONE], false));
            await act(async () => api.release());

            await waitFor(() => expect(api.requests.filter((request) => request.method !== 'GET')).toHaveLength(2));
            await waitFor(() => expect(client.isMutating()).toBe(0));
            expect(readStates(client)).toEqual([false, false]);
        });

        test('its answer leaves the article to a mark of everything, still on its way', async () => {
            api.answer('POST', '/api/items/mark-all-read', { held: true, body: MARKED }, { held: true, body: MARKED });
            api.answer('PUT', '/api/items/read', unread);

            const { result, client } = renderReaderLibrary();

            seedList(client);
            await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
            await act(async () => void result.current.setRead([READ_ONE], false));
            await act(async () => void result.current.markAllRead({ kind: 'all' }, 'Everything'));
            await act(async () => api.releaseNext());

            await waitFor(() => expect(api.requests).toHaveLength(3));
            expect(readStates(client)).toEqual([true, true]);
            await act(async () => api.release());
        });
    });

    test('a failure leaves what the reader marked meanwhile as they marked it', async () => {
        const saved = (id: string) => ({ body: { updated: [id], counts: { feeds: [] } } });

        api.answer('POST', '/api/items/mark-all-read', { held: true, ...FAILED });
        api.answer('PUT', '/api/items/read', saved('1'), saved('1'));

        const { result, client } = renderReaderLibrary();

        seedList(client);
        await act(async () => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
        // Unread, and read again after all.
        await act(async () => void result.current.setRead([{ ...ONE, isRead: true }], false));
        await act(async () => void result.current.setRead([ONE], true));

        await act(async () => api.release());
        await waitFor(() => expect(shownToast()?.tone).toBe('error'));
        expect(readStates(client)).toEqual([true, false]);
    });

    test('a categories read already on its way never brings back the counts from before', async () => {
        const totals = (unreadTotal: number) => ({ categories: [], uncategorized: null, feeds: [], unreadTotal, itemTotal: 0 });

        // The second read is the first one made again, once the mark is saved.
        api.answer('GET', '/api/categories', { held: true, body: totals(99) }, { held: true, body: totals(1) });
        api.answer('POST', '/api/items/mark-all-read', { held: true, body: { ...MARKED, counts: { feeds: [count('f-css', 'design', 0)] } } });

        const { result, client } = renderReaderLibrary();

        act(() => void result.current.categories.reload());
        await waitFor(() => expect(api.requests).toHaveLength(1));
        act(() => void result.current.markAllRead({ kind: 'category', id: 'design' }, 'Design'));
        await act(async () => api.release('/api/categories'));
        await waitFor(() => expect(client.isFetching()).toBe(0));
        expect(result.current.categories.state.unreadTotal).not.toBe(99);

        await act(async () => api.release('/api/items/mark-all-read'));
        await waitFor(() => expect(result.current.categories.state.unreadTotal).toBe(2));

        await waitFor(() => expect(client.isFetching()).toBe(1));
        await act(async () => api.release('/api/categories'));
        await waitFor(() => expect(result.current.categories.state.unreadTotal).toBe(1));
    });
});
