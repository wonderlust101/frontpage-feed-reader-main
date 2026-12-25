// StatusBar: the yellow bar on a list page while offline or after a refresh that failed; offline first, × until the next
// time, and what a screen reader hears.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { onlineManager, QueryClient, QueryClientProvider, useInfiniteQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { StatusBar } from '../../../../src/app/(app)/_components/status-bar';
import { useListRefresh } from '../../../../src/app/(app)/_hooks/use-list-refresh';
import { ListRefreshContext } from '../../../../src/app/(app)/_lib/list-refresh';
import { FeedbackProvider, useFeedback } from '../../../../src/components/feedback/feedback-store';

withDom();

let client: QueryClient;
let fails: boolean;

beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fails = false;
    window.history.replaceState(null, '', '/all');
});

afterEach(() => {
    client.clear();
    Reflect.deleteProperty(navigator, 'onLine');
    // The query cache's own online flag is shared by every test file.
    onlineManager.setOnline(true);
});

function setOnline(isOnline: boolean) {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
    window.dispatchEvent(new Event(isOnline ? 'online' : 'offline'));
}

function List() {
    useInfiniteQuery({
        queryKey: ['items', 'all'],
        queryFn: () => (fails ? Promise.reject(new Error('down')) : Promise.resolve({ items: [], asOf: new Date().toISOString() })),
        initialPageParam: null,
        getNextPageParam: () => 'next',
        networkMode: 'always',
    });

    return null;
}

function Shell({ children }: { children: ReactNode }) {
    const refresh = useListRefresh();

    return (
        <ListRefreshContext value={refresh}>
            <main><h1 tabIndex={-1}>All Items</h1></main>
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
const said = () => screen.getByTestId('said').textContent;

describe('StatusBar', () => {
    test('a list that loaded, online, has no bar', async () => {
        await show();

        expect(hasBar()).toBe(false);
    });

    test('going offline shows the bar and says so; coming back takes it away', async () => {
        await show();
        act(() => setOnline(false));

        expect(screen.getByRole('region', { name: 'You’re offline' }).textContent).toContain('You can read what’s already loaded');
        expect(said()).toBe("You're offline.");

        act(() => setOnline(true));

        expect(hasBar()).toBe(false);
    });

    test('with no article list on screen, offline shows and says nothing', async () => {
        await show(null);
        act(() => setOnline(false));

        expect(hasBar()).toBe(false);
        expect(said()).toBe('');
    });

    test('Try Again while still offline says so', async () => {
        await show();
        act(() => setOnline(false));
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

        expect(screen.getByRole('button', { name: 'Trying…' }).getAttribute('aria-busy')).toBe('true');

        await screen.findByRole('region', { name: 'Still offline' }, { timeout: 2_000 });
        expect(said()).toBe('Still offline. Reconnect, then try again.');
    });

    test('a refresh that fails shows the bar over the old articles, and Try Again that works takes it away', async () => {
        await show();
        fails = true;
        await refetch();

        await screen.findByRole('region', { name: 'Couldn’t refresh' });
        expect(said()).toBe("Couldn't refresh.");

        // Marking an article as read writes to the list; the failure stands.
        act(() => void client.setQueryData(['items', 'all'], (data: object) => ({ ...data })));
        expect(screen.getByRole('region', { name: 'Couldn’t refresh' })).toBeTruthy();

        fails = false;
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));
        await waitFor(() => expect(hasBar()).toBe(false));
    });

    test('Close hides it until it happens again, and moves focus to the title', async () => {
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
        expect(document.activeElement?.textContent).toBe('All Items');

        await refetch();
        await screen.findByRole('region', { name: 'Couldn’t refresh' });
    });
});
