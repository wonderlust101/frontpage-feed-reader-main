// The guest's shell: unread counts from the API's numbers and the device's marks, another tab's reads coming through,
// a quiet note when they fail, a cache of its own that ends no session on a 401, no reader-only actions, and
// the signed-out toast once after /signed-out.

import { path, trackNavigations, fullLoads, navigations } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, GuestFeedSummary, ItemCountsResponse, ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import { pageKeyCookie } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { useInfiniteQuery, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { Suspense, useEffect, type ReactNode } from 'react';
import ReaderError from '../../../../src/app/(app)/error';
import { GuestShell } from '../../../../src/app/(app)/_components/guest-shell';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { useLibrarySource } from '../../../../src/app/(app)/_lib/library-source';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { useLayoutActions, useReadActions } from '../../../../src/app/(app)/_lib/shared-library';
import { parseGuestLayouts } from '../../../../src/features/guest/guest-layouts';
import { guestLists } from '../../../../src/features/guest/guest-library';
import { READ_MARKS_KEY, type ReadMarks } from '../../../../src/features/guest/read-marks';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const HOUR = 60 * 60 * 1000;

const FEED_A: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null, description: '', isFailing: false };

const FEED_B: GuestFeedSummary = { id: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', title: 'The Verge', slug: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', categoryId: 'technology', siteUrl: 'https://theverge.com', iconUrl: null, description: '', isFailing: false };

let api: ApiStub;
let start: string;
let sinces: string[];

beforeEach(() => {
    localStorage.clear();
    trackNavigations();
    api = stubApi();
    sinces = [];

    const stubbed = globalThis.fetch;

    // The stub keeps only the path: this keeps the counts' `since` too.
    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(String(input), 'http://api.test');

        if (url.pathname.endsWith('/api/guest/items/counts'))
            sinces.push(url.searchParams.get('since') ?? '');

        return stubbed(input, init);
    }) as typeof fetch;
    // A start two hours ago, on the minute, so the counts are asked for at that time exactly.
    start = new Date(Math.floor((Date.now() - 2 * HOUR) / 60_000) * 60_000).toISOString();
    saveMarks({ version: 1, start, cutoffs: {}, marks: {} });
});

afterEach(() => {
    api.restore();
    localStorage.clear();
    path.name = '/all';
});

function saveMarks(marks: ReadMarks) {
    localStorage.setItem(READ_MARKS_KEY, JSON.stringify(marks));
}

function item(id: string, feed: GuestFeedSummary, firstSeenAt: string): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: feed.id, title: feed.title, slug: feed.id, categoryId: feed.categoryId, iconUrl: null, health: 'active', language: null },
        title: `Story ${id}`,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: firstSeenAt,
        firstSeenAt,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

// Two new in BBC News (unread), one in The Verge from before the start (read).
function firstPage(): ItemListResponse {
    const recent = new Date(Date.now() - HOUR).toISOString();

    return {
        items: [item('a1', FEED_A, recent), item('a2', FEED_A, recent), item('b1', FEED_B, new Date(Date.now() - 5 * HOUR).toISOString())],
        nextCursor: null,
        asOf: new Date().toISOString(),
        hasPictures: null,
    };
}

const COUNTS: ItemCountsResponse = {
    total: { items: 3, unread: 2 },
    categories: [
        { categoryId: 'world-news', items: 2, unread: 2 },
        { categoryId: 'technology', items: 1, unread: 0 },
    ],
    feeds: [
        { feedId: FEED_A.id, categoryId: 'world-news', items: 2, unread: 2 },
        { feedId: FEED_B.id, categoryId: 'technology', items: 1, unread: 0 },
    ],
};

// The rows of All Items as the shared list reads them, with each one's read state and a Mark as read.
function Rows({ page }: { page: ItemListResponse }) {
    const source = useLibrarySource();
    const { setRead, markAllRead } = useReadActions();
    const { data } = useInfiniteQuery(source.items({ kind: 'all' }, page));

    return (
        <>
            <ul aria-label="Rows">
                {data?.map((row) => (
                    <li key={row.id} data-read={row.isRead}>
                        {row.title}
                        <button type="button" onClick={() => void setRead([row], true)}>
                            Read {row.id}
                        </button>
                    </li>
                ))}
            </ul>
            <button type="button" onClick={() => void markAllRead({ kind: 'category', id: 'world-news' }, 'World News')}>
                Mark World News read
            </button>
            <button type="button" onClick={() => void markAllRead({ kind: 'all' }, 'Front Page')}>
                Mark all items read
            </button>
        </>
    );
}

// Returns the render's rerender (the same shell drawn again, as a navigation does) and unmount.
async function renderGuest(children: ReactNode = <Rows page={firstPage()} />) {
    const lists = Promise.resolve(guestLists({ feeds: [FEED_A, FEED_B] }, parseGuestLayouts(undefined)));
    const tree = () => (
        <Suspense fallback={<p>Loading</p>}>
            <GuestShell lists={lists} sections={[]} sources={[]} account={null} headerEnd={null}>
                {children}
            </GuestShell>
        </Suspense>
    );
    let rendered!: ReturnType<typeof render>;

    await act(async () => {
        rendered = render(tree());
    });
    await screen.findAllByRole('link', { name: /World News/, hidden: true });

    return { rerender: () => act(() => rendered.rerender(tree())), unmount: rendered.unmount };
}

// The sidebar's row for a category (the drawer has a copy).
function sidebarRow(name: string) {
    return screen.getAllByRole('link', { name: new RegExp(name), hidden: true })[0]!;
}

// The row's unread pill as a screen reader hears it, e.g. '2 unread'; null with no pill.
function unreadOf(name: string) {
    return sidebarRow(name).querySelector('.sr-only')?.textContent ?? null;
}

function readState(id: string) {
    return screen.getByText(`Story ${id}`).closest('li')?.getAttribute('data-read');
}

describe('a guest who signed in in another tab', () => {
    const PAGE_KEY = pageKeyCookie();

    // The next page comes as the reader's, which needs the reader's shell: here, one that fails without it.
    function ReadersPage(): ReactNode {
        throw new Error('useSidebar is only for use inside its provider');
    }

    afterEach(() => {
        document.cookie = `${PAGE_KEY}=; path=/; max-age=0`;
        window.history.replaceState(null, '', '/all');
    });

    async function renderThenOpen(next: ReactNode) {
        const lists = Promise.resolve(guestLists({ feeds: [FEED_A, FEED_B] }, parseGuestLayouts(undefined)));
        const tree = (page: ReactNode) => (
            <Suspense fallback={<p>Loading</p>}>
                <GuestShell lists={lists} sections={[]} sources={[]} account={null} headerEnd={null}>
                    {page}
                </GuestShell>
            </Suspense>
        );
        let rendered!: ReturnType<typeof render>;

        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await act(async () => {
            rendered = render(tree(<p>The guest’s page</p>));
        });
        expect(fullLoads).toEqual([]);

        return async (pathname = '/category/gaming') => {
            path.name = pathname;
            window.history.replaceState(null, '', `${pathname}?sort=new#top`);
            await act(async () => rendered.rerender(tree(next)));
        };
    }

    test('gets the next page in full, as the reader', async () => {
        const open = await renderThenOpen(<ReadersPage />);

        document.cookie = `${PAGE_KEY}=abc; path=/`;
        await open();

        // Without the #: the same address with one only scrolls.
        expect(fullLoads).toEqual(['/category/gaming?sort=new']);

        // Another link pressed before it has loaded.
        await open('/all');
        expect(fullLoads).toEqual(['/category/gaming?sort=new', '/all?sort=new']);
    });

    // Their link to the page they are on brings the reader's page without the address changing: it fails, and comes here.
    test('the error page gives way to the page in full too', async () => {
        document.cookie = `${PAGE_KEY}=abc; path=/`;
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        render(<ReaderError error={new Error('Boom')} retry={() => {}} />, { wrapper: FeedbackProvider });

        expect(fullLoads).toEqual(['/all']);
        expect(screen.queryByRole('button', { name: /Try Again/ })).toBeNull();
    });

    test('nobody signed in: the next page shows as ever', async () => {
        const open = await renderThenOpen(<p>The next page</p>);

        await open();

        expect(screen.getByText('The next page')).toBeTruthy();
        expect(fullLoads).toEqual([]);
    });
});

describe('GuestShell', () => {
    test('shows each category\'s unread count and All Items\', asked for once per cut-off', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        await waitFor(() => expect(unreadOf('World News')).toBe('2 unread'));
        expect(unreadOf('Front Page')).toBe('2 unread');
        expect(unreadOf('Technology')).toBeNull();
        expect(api.requests.filter((request) => request.path === '/api/guest/items/counts')).toHaveLength(1);
        expect(api.requests.every((request) => request.cookie === null)).toBeTrue();
    });

    test('lays the device\'s marks over the server\'s rows, then a read lowers the count', async () => {
        saveMarks({ version: 1, start, cutoffs: {}, marks: { a2: { isRead: true, feedId: FEED_A.id, categoryId: 'world-news', firstSeenAt: firstPage().items[1]!.firstSeenAt } } });
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        await waitFor(() => expect(readState('a2')).toBe('true'));
        expect(readState('a1')).toBe('false');
        expect(readState('b1')).toBe('true');
        await waitFor(() => expect(unreadOf('World News')).toBe('1 unread'));

        fireEvent.click(screen.getByRole('button', { name: 'Read a1' }));

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(unreadOf('World News')).toBeNull());
        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').marks.a1.isRead).toBeTrue();
    });

    test('a read in another tab reaches the rows and the counts', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();
        await waitFor(() => expect(unreadOf('World News')).toBe('2 unread'));

        act(() => {
            saveMarks({ version: 1, start, cutoffs: {}, marks: { a1: { isRead: true, feedId: FEED_A.id, categoryId: 'world-news', firstSeenAt: firstPage().items[0]!.firstSeenAt } } });
            window.dispatchEvent(new StorageEvent('storage', { key: READ_MARKS_KEY }));
        });

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(unreadOf('World News')).toBe('1 unread'));
        expect(unreadOf('Front Page')).toBe('1 unread');
    });

    test('mark all as read takes a category to 0 at once, says so with Undo, and Undo brings it back', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS }, { body: { ...COUNTS, feeds: COUNTS.feeds.map((feed) => ({ ...feed, unread: 0 })) } });
        await renderGuest();
        await waitFor(() => expect(unreadOf('World News')).toBe('2 unread'));

        fireEvent.click(screen.getByRole('button', { name: 'Mark World News read' }));

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(unreadOf('World News')).toBeNull());
        expect(Object.keys(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').cutoffs)).toEqual(['c/world-news']);
        expect(screen.getByText('Marked as read')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Undo/ }));

        await waitFor(() => expect(readState('a1')).toBe('false'));
        await waitFor(() => expect(unreadOf('World News')).toBe('2 unread'));
    });

    test('mark all as read stays at 0 when the API counts what came in during the cut-off\'s minute', async () => {
        // Half past a minute: the cut-off is that minute's start, and the article first seen since then is counted unread.
        const now = Math.floor(Date.now() / 60_000) * 60_000 + 30_000;

        setSystemTime(new Date(now));

        try {
            const page = firstPage();
            const counted = (unreadA: number): ItemCountsResponse => ({
                total: { items: 4, unread: unreadA },
                categories: [{ categoryId: 'world-news', items: 3, unread: unreadA }, COUNTS.categories[1]!],
                feeds: [{ feedId: FEED_A.id, categoryId: 'world-news', items: 3, unread: unreadA }, COUNTS.feeds[1]!],
            });

            page.items.unshift(item('a0', FEED_A, new Date(now - 10_000).toISOString()));
            api.answer('GET', '/api/guest/items/counts', { body: counted(3) }, { body: counted(1) });
            await renderGuest(<Rows page={page} />);
            await waitFor(() => expect(unreadOf('World News')).toBe('3 unread'));

            fireEvent.click(screen.getByRole('button', { name: 'Mark World News read' }));

            await waitFor(() => expect(sinces).toHaveLength(2));
            await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

            expect(sinces.every((since) => Date.parse(since) <= now)).toBeTrue();
            expect(['a0', 'a1', 'a2'].map(readState)).toEqual(['true', 'true', 'true']);
            expect(unreadOf('World News')).toBeNull();
            expect(unreadOf('Front Page')).toBeNull();
        } finally {
            setSystemTime();
        }
    });

    test('asks once for each cut-off, and counts each category from its own', async () => {
        const cutoff = new Date(Date.parse(start) + HOUR / 2).toISOString();

        saveMarks({ version: 1, start, cutoffs: { 'c/world-news': cutoff }, marks: {} });
        api.answer('GET', '/api/guest/items/counts', { body: { ...COUNTS, feeds: [COUNTS.feeds[0]!, { ...COUNTS.feeds[1]!, unread: 1 }] } }, { body: { ...COUNTS, feeds: [{ ...COUNTS.feeds[0]!, unread: 1 }, COUNTS.feeds[1]!] } });
        await renderGuest();

        await waitFor(() => expect(unreadOf('World News')).toBe('1 unread'));
        expect(unreadOf('Technology')).toBe('1 unread');
        expect(unreadOf('Front Page')).toBe('2 unread');
        expect(sinces).toEqual([start, cutoff]);
    });

    test('mark all as read on All Items clears every count, and Undo brings them back', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS }, { body: { ...COUNTS, feeds: COUNTS.feeds.map((feed) => ({ ...feed, unread: 0 })) } });
        await renderGuest();
        await waitFor(() => expect(unreadOf('Front Page')).toBe('2 unread'));

        fireEvent.click(screen.getByRole('button', { name: 'Mark all items read' }));

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(unreadOf('Front Page')).toBeNull());
        expect(unreadOf('World News')).toBeNull();
        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').start).not.toBe(start);

        fireEvent.click(screen.getByRole('button', { name: /Undo/ }));

        await waitFor(() => expect(readState('a1')).toBe('false'));
        await waitFor(() => expect(unreadOf('Front Page')).toBe('2 unread'));
        expect(unreadOf('World News')).toBe('2 unread');
        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').start).toBe(start);
    });

    test('a read of an article the device already calls read changes nothing, whatever the cache says', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });

        function ReadOld() {
            const { setRead } = useReadActions();

            return (
                <button type="button" onClick={() => void setRead([item('b1', FEED_B, new Date(Date.now() - 5 * HOUR).toISOString())], true)}>
                    Read old
                </button>
            );
        }

        await renderGuest(<ReadOld />);
        fireEvent.click(screen.getByRole('button', { name: 'Read old' }));

        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').marks).toEqual({});
    });

    test('an article read again from the API takes its neighbours\' state from the cached rows', async () => {
        const page = firstPage();
        const neighbour = { id: 'a1', shortId: 'a1', title: 'Story a1', sortAt: page.items[0]!.sortAt, isRead: false, feed: { id: FEED_A.id, title: FEED_A.title, slug: FEED_A.id, iconUrl: null } };
        const article: ItemResponse = { item: { ...page.items[2]!, contentHtml: '', updatedAt: null, readingMinutes: 1 }, newer: neighbour, older: null };
        const clients: QueryClient[] = [];

        function Article() {
            const source = useLibrarySource();
            const { data } = useQuery(source.item({ kind: 'all' }, 'b1', article));

            clients.push(useQueryClient());

            return <p data-testid="newer">{String(data?.newer?.isRead)}</p>;
        }

        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        api.answer('GET', '/api/guest/items/b1', { body: article });
        await renderGuest(
            <>
                <Rows page={page} />
                <Article />
            </>,
        );
        await waitFor(() => expect(screen.getByTestId('newer').textContent).toBe('false'));

        await act(() => clients[0]!.refetchQueries({ queryKey: ['item'] }));

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/guest/items/b1')).toBeTrue());
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
        expect(screen.getByTestId('newer').textContent).toBe('false');
    });

    test('counts that fail show "?" on every row and a quiet note, the rows still take the device\'s marks, and Count Again brings them back', async () => {
        api.answer('GET', '/api/guest/items/counts', { status: 400, body: { error: { code: 'invalid_input', message: 'Bad', retryable: false } } }, { body: COUNTS });
        await renderGuest();

        await waitFor(() => expect(readState('b1')).toBe('true'));
        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/guest/items/counts')).toBeTrue());
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(screen.getAllByText('unread count didn’t load').length).toBeGreaterThan(1);
        expect(document.querySelector('.toast')).toBeNull();
        expect(screen.getAllByText('Couldn’t load unread count.').length).toBeGreaterThan(0);

        fireEvent.click(screen.getAllByRole('button', { name: 'Count Again' })[0]!);

        await waitFor(() => expect(screen.queryAllByText('unread count didn’t load').length).toBe(0));
        expect(unreadOf('Front Page')).not.toBeNull();
    });

    test('a 401 from the guest API never sends the visitor to sign out', async () => {
        api.answer('GET', '/api/guest/items/counts', { status: 401, body: { error: { code: 'unauthorized', message: 'No', retryable: false } } });
        await renderGuest();

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/guest/items/counts')).toBeTrue());
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(fullLoads).toEqual([]);
    });

    test('has a cache of its own, with nothing from a reader shown before it', async () => {
        render(
            <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
                <p>Reader</p>
            </ReaderSession>,
        );
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });

        const clients: QueryClient[] = [];

        function CacheProbe() {
            const client = useQueryClient();

            useEffect(() => void clients.push(client));

            return null;
        }

        await renderGuest(<CacheProbe />);

        const cached = clients[0]!.getQueryCache().getAll().map((query) => query.state.data);

        const categories = cached.find((data): data is CategoryListResponse => typeof data === 'object' && data !== null && 'unreadTotal' in data);

        expect(categories?.categories.map((category) => category.id)).toEqual(CATALOGUE.map((category) => category.id));
        expect(JSON.stringify(cached)).not.toContain('CSS-Tricks');
    });

    test('a page\'s layout goes into the cookie and the cached lists, and is said aloud', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });

        const clients: QueryClient[] = [];

        function LayoutProbe() {
            const { setPageLayout } = useLayoutActions();
            const client = useQueryClient();

            useEffect(() => void clients.push(client));

            return (
                <button type="button" onClick={() => void setPageLayout({ kind: 'category', id: 'world-news' }, 'cards')}>
                    Cards
                </button>
            );
        }

        await renderGuest(<LayoutProbe />);
        fireEvent.click(screen.getByRole('button', { name: 'Cards' }));

        const categories = clients[0]!.getQueryData<CategoryListResponse>(['categories']);

        expect(document.cookie).toContain('frontpage-guest-layouts=c/world-news:c');
        expect(categories?.categories.find((category) => category.id === 'world-news')?.layout).toBe('cards');
        await waitFor(() => expect(document.body.textContent).toContain('World News now shows Cards'));
        document.cookie = 'frontpage-guest-layouts=; path=/; max-age=0';
    });

    test('offers no Add feed and no Settings', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        expect(screen.queryAllByRole('button', { name: 'Add Feed', hidden: true })).toHaveLength(0);
        expect(screen.queryAllByRole('link', { name: /settings/i, hidden: true })).toHaveLength(0);
    });

    // A guest's rows have no feeds to show, no name to change and no place to move to: the list's instructions say only
    // what works.
    test('the sidebar tells a screen reader only the keys a guest has', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        const nav = screen.getAllByRole('navigation', { name: 'Categories', hidden: true })[0]!;
        const hint = document.getElementById(nav.getAttribute('aria-describedby') ?? '')?.textContent;

        expect(hint).toBe('Arrow keys move between categories. Shift+F10 opens a category’s colors.');
    });

    test('draws the error page inside the shell, with its way back to the list', async () => {
        path.name = `/category/world-news/${FEED_A.id}`;
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest(<ReaderError error={new Error('Boom')} retry={() => {}} />);

        expect(screen.getByRole('link', { name: 'Back to World News' })).toBeTruthy();
    });

    test('the palette\'s feeds open their own guest feed pages', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        act(() => void fireEvent.keyDown(window, { key: 'k', ctrlKey: true }));
        fireEvent.change(screen.getByRole('combobox', { name: 'Search and Jump' }), { target: { value: 'verge' } });

        const option = within(screen.getByRole('listbox', { name: 'Results' })).getByRole('option', { name: /The Verge/ });

        expect(option.textContent).toContain('Technology');

        fireEvent.click(option);

        expect(navigations.at(-1)).toBe(`/feed/${FEED_B.id}`);
    });

    test('the palette offers a guest neither Discover’s feeds nor Add Feed from an address', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        act(() => void fireEvent.keyDown(window, { key: 'k', ctrlKey: true }));

        for (const value of ['minimalist', 'nngroup.com']) {
            fireEvent.change(screen.getByRole('combobox', { name: 'Search and Jump' }), { target: { value } });
            expect(screen.queryByRole('group', { name: 'On Discover' }) === null).toBe(true);
            expect(screen.queryByRole('option', { name: /^Add Feed from/ }) === null).toBe(true);
        }

        expect(api.requests.map((request) => request.path)).not.toContain('/api/guest/feeds');
    });

    test('after /signed-out, says once that the visitor was signed out, with Sign in back to this page', async () => {
        sessionStorage.setItem('frontpage-signed-out', '1');
        path.name = '/category/world-news';
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        const toast = await screen.findByText('Sign in to see your feeds.');

        expect(toast.closest('p')?.textContent).toBe('Signed out. Sign in to see your feeds.');
        expect(screen.getByRole('link', { name: 'Sign In' }).getAttribute('href')).toBe('/sign-in?next=%2Fcategory%2Fworld-news');
        expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
        // Sky, not Lemon: the variable, so it never depends on a class Tailwind built.
        expect(toast.closest('.toast')?.querySelector<HTMLElement>('[style]')?.style.backgroundColor).toBe('var(--color-field-sky)');
        expect(sessionStorage.getItem('frontpage-signed-out')).toBeNull();
        // Ten seconds, not a message's four: it is all that explains somebody else's feeds.
        expect(toast.closest('.toast')?.outerHTML).toContain('--toast-window: 10000ms');
    });

    // The visitor may open an article within the toast's 10 s: Sign in comes back to where they are, not where it showed.
    test('the toast\'s Sign in follows the visitor to the page they are on', async () => {
        sessionStorage.setItem('frontpage-signed-out', '1');
        path.name = '/category/world-news';
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });

        const { rerender } = await renderGuest();

        await screen.findByText('Sign in to see your feeds.');
        path.name = '/category/world-news/a1';
        rerender();

        expect(screen.getByRole('link', { name: 'Sign In' }).getAttribute('href')).toBe('/sign-in?next=%2Fcategory%2Fworld-news%2Fa1');
    });

    test('shown once: the next shell mount, with the flag taken, shows none', async () => {
        sessionStorage.setItem('frontpage-signed-out', '1');
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });

        const { unmount } = await renderGuest();

        await screen.findByText('Sign in to see your feeds.');
        unmount();
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(screen.queryByText('Sign in to see your feeds.')).toBeNull();
    });

    test('without the flag, no signed-out toast', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(screen.queryByText('Sign in to see your feeds.')).toBeNull();
    });
});
