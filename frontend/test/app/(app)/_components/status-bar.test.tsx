// StatusBar: offline and back online on any page, and a list's refresh that failed: what each offers, how long a closed one stays
// closed, and what a screen reader hears.

import { path } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { onlineManager, QueryClient, QueryClientProvider, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test';
import { useEffect, type ReactNode } from 'react';
import { BACK_ONLINE_MS, SAME_OUTAGE_MS, StatusBar } from '../../../../src/app/(app)/_components/status-bar';
import { useListRefresh } from '../../../../src/app/(app)/_hooks/use-list-refresh';
import { ListRefreshContext } from '../../../../src/app/(app)/_lib/list-refresh';
import { FeedbackProvider, useFeedback } from '../../../../src/components/feedback/feedback-store';
import { CATEGORIES_KEY } from '../../../../src/lib/query/keys';

withDom();

let client: QueryClient;
let fails: boolean;

beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fails = false;
    window.history.replaceState(null, '', '/all');
});

afterEach(() => {
    jest.useRealTimers();
    path.name = '/all';
    client.clear();
    Reflect.deleteProperty(navigator, 'onLine');
    // The query cache's own online flag is shared by every test file.
    onlineManager.setOnline(true);
});

function setOnline(isOnline: boolean) {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
    window.dispatchEvent(new Event(isOnline ? 'online' : 'offline'));
}

let loadMore: () => Promise<unknown>;

function List() {
    const query = useInfiniteQuery({
        queryKey: ['items', 'all'],
        queryFn: () => (fails ? Promise.reject(new Error('down')) : Promise.resolve({ items: [], asOf: new Date().toISOString() })),
        initialPageParam: null,
        getNextPageParam: () => 'next',
        networkMode: 'always',
    });

    useEffect(() => {
        loadMore = () => query.fetchNextPage();
    });

    return null;
}

function Shell({ children }: { children: ReactNode }) {
    const refresh = useListRefresh();

    return (
        <ListRefreshContext value={refresh}>
            <main><h1 tabIndex={-1}>Front Page</h1></main>
            {children}
            <StatusBar />
            <Said />
        </ListRefreshContext>
    );
}

function Said() {
    return <output data-testid="said">{useFeedback((state) => state.said.message)}</output>;
}

async function show(children: ReactNode = <List />) {
    render(<QueryClientProvider client={client}><FeedbackProvider><Shell>{children}</Shell></FeedbackProvider></QueryClientProvider>);

    if (children)
        await waitFor(() => expect(client.getQueryState(['items', 'all'])?.status).toBe('success'));
}

const refetch = () => act(() => client.refetchQueries({ queryKey: ['items', 'all'] }));
// A boolean: printing a DOM element on failure is slow.
const hasBar = () => screen.queryByRole('region') !== null;
const bar = (name: string) => screen.getByRole('region', { name });
const said = () => screen.getByTestId('said').textContent;

describe('StatusBar', () => {
    test('a list that loaded, online, has no bar', async () => {
        await show();

        expect(hasBar()).toBe(false);
    });

    test('going offline says so and offers no button; coming back confirms it, then leaves', async () => {
        await show();
        act(() => setOnline(false));

        expect(bar('You’re offline').textContent).toContain('You can read what’s already loaded');
        expect(screen.queryAllByRole('button', { name: 'Try Again' })).toHaveLength(0);
        expect(said()).toBe('You’re offline.');

        const offlineBar = bar('You’re offline');

        jest.useFakeTimers();
        act(() => setOnline(true));
        // The same bar, so it turns green in place.
        expect(bar('Back online') === offlineBar).toBe(true);

        expect(bar('Back online').textContent).toContain('Picking up where you left off');
        expect(screen.queryAllByRole('button')).toHaveLength(0);
        expect(said()).toBe('Back online.');

        act(() => void jest.advanceTimersByTime(BACK_ONLINE_MS));
        expect(hasBar()).toBe(false);
    });

    test('closed, it stays closed when the same connection drops again soon, and says nothing on the way back', async () => {
        await show();
        act(() => setOnline(false));
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        act(() => setOnline(true));
        expect(hasBar()).toBe(false);

        act(() => setOnline(false));
        expect(hasBar()).toBe(false);

        // Long enough after, it is another outage.
        act(() => setOnline(true));

        const now = Date.now();
        const clock = spyOn(Date, 'now').mockImplementation(() => now + SAME_OUTAGE_MS + 1);

        act(() => setOnline(false));
        clock.mockRestore();
        expect(hasBar()).toBe(true);
    });

    test('coming back reads a list again whose refresh failed', async () => {
        await show();
        fails = true;
        await refetch();
        await screen.findByRole('region', { name: 'Couldn’t refresh' });
        act(() => setOnline(false));
        expect(hasBar()).toBe(true);

        fails = false;
        await act(async () => setOnline(true));
        await waitFor(() => expect(client.getQueryState(['items', 'all'])?.status).toBe('success'));
    });

    test('coming back reads the sidebar’s counts again, though they are fresh', async () => {
        let reads = 0;

        function Sidebar() {
            useQuery({ queryKey: CATEGORIES_KEY, queryFn: () => Promise.resolve((reads += 1)), staleTime: Infinity, refetchOnReconnect: false });

            return null;
        }

        await show(<><List /><Sidebar /></>);
        await waitFor(() => expect(reads).toBe(1));
        act(() => setOnline(false));
        act(() => setOnline(true));

        await waitFor(() => expect(reads).toBe(2));
    });

    test('in Settings, with no article list on screen, offline says that changes won’t save', async () => {
        path.name = '/settings/account';
        await show(null);
        act(() => setOnline(false));

        expect(bar('You’re offline').textContent).toContain('Changes won’t save until you’re back');
        expect(said()).toBe('You’re offline.');
    });

    // Its settings are kept on the device, so they save at once.
    test('on the Reading page it doesn’t say so', async () => {
        path.name = '/settings/reading';
        await show(null);
        act(() => setOnline(false));

        expect(bar('You’re offline').textContent).not.toContain('Changes');
    });

    test('a refresh that fails shows the bar over the old articles, and a Try Again that works takes it away', async () => {
        await show();
        fails = true;
        await refetch();

        await screen.findByRole('region', { name: 'Couldn’t refresh' });
        expect(said()).toBe('Couldn’t refresh.');

        // Marking an article as read writes to the list; the failure stands.
        act(() => void client.setQueryData(['items', 'all'], (data: object) => ({ ...data })));
        expect(screen.getByRole('region', { name: 'Couldn’t refresh' })).toBeTruthy();

        fails = false;
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));
        await waitFor(() => expect(hasBar()).toBe(false));
    });

    test('Load more working leaves the bar: the first page is still the old one', async () => {
        await show();
        fails = true;
        await refetch();
        await screen.findByText('Couldn’t refresh');

        fails = false;
        await act(async () => void (await loadMore()));

        expect(client.getQueryData<{ pages: unknown[] }>(['items', 'all'])?.pages).toHaveLength(2);
        expect(screen.queryByText('Couldn’t refresh') !== null).toBe(true);
    });

    describe('a failed refresh, then the list is written to', () => {
        const NEWER = '2030-01-01T00:00:00.000Z';

        // As the cache holds it, with its first page read at `asOf`.
        function write(key: string, asOf?: string) {
            act(() => {
                client.setQueryData<{ pages: { asOf: string }[] }>(['items', key], (list) => list && { ...list, pages: list.pages.map((page) => ({ ...page, asOf: asOf ?? page.asOf })) });
            });
        }

        async function failRefresh() {
            await show();
            fails = true;
            await refetch();
            await waitFor(() => expect(hasBar()).toBe(true));
        }

        test('new articles put in it end the bar', async () => {
            await failRefresh();
            write('all', NEWER);

            await waitFor(() => expect(hasBar()).toBe(false));
        });

        test('so do they after Load more', async () => {
            await failRefresh();
            fails = false;
            await act(() => loadMore());
            write('all', NEWER);

            await waitFor(() => expect(hasBar()).toBe(false));
        });

        test('an article marked read leaves it, in this list or another', async () => {
            client.setQueryData(['items', 'feed', 'f-css'], { pages: [{ items: [], asOf: NEWER }], pageParams: [null] });
            await failRefresh();
            write('all');
            act(() => void client.setQueryData<object>(['items', 'feed', 'f-css'], (list) => list && { ...list }));
            await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 10))));

            expect(hasBar()).toBe(true);
        });
    });

    test('Close hides it while it keeps failing, until a refresh works, and moves focus to the title', async () => {
        await show();
        fails = true;
        await refetch();
        await screen.findByRole('region', { name: 'Couldn’t refresh' });

        const { checkVisibility } = Element.prototype;

        // Nothing is laid out here; the title counts as shown.
        Element.prototype.checkVisibility = () => true;
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        Element.prototype.checkVisibility = checkVisibility;

        expect(hasBar()).toBe(false);
        expect(document.activeElement?.textContent).toBe('Front Page');

        await refetch();
        expect(hasBar()).toBe(false);

        fails = false;
        await refetch();
        fails = true;
        await refetch();
        await screen.findByRole('region', { name: 'Couldn’t refresh' });
    });
});
