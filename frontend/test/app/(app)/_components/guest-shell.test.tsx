// The guest's shell: unread counts from the API's numbers and the device's marks, another tab's reads coming through,
// no counts (and no error) when they fail, a cache of its own that ends no session on a 401, and no reader-only actions.

import { path, trackNavigations, fullLoads, navigations } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, GuestFeedSummary, ItemCountsResponse, ItemListResponse, ItemSummary } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { useInfiniteQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Suspense, useEffect, type ReactNode } from 'react';
import ReaderError from '../../../../src/app/(app)/error';
import { GuestShell } from '../../../../src/app/(app)/_components/guest-shell';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { useLibrarySource } from '../../../../src/app/(app)/_lib/library-source';
import { useLayoutActions, useReadActions } from '../../../../src/app/(app)/_lib/shared-library';
import { parseGuestLayouts } from '../../../../src/features/guest/guest-layouts';
import { guestLists } from '../../../../src/features/guest/guest-library';
import { READ_MARKS_KEY, type ReadMarks } from '../../../../src/features/guest/read-marks';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const HOUR = 60 * 60 * 1000;

const FEED_A: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null };

const FEED_B: GuestFeedSummary = { id: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', title: 'The Verge', categoryId: 'technology', siteUrl: 'https://theverge.com', iconUrl: null };

let api: ApiStub;
let start: string;

beforeEach(() => {
    localStorage.clear();
    trackNavigations();
    api = stubApi();
    // A start two hours ago, on the minute, so the counts are asked for at that time exactly.
    start = new Date(Math.floor((Date.now() - 2 * HOUR) / 60_000) * 60_000).toISOString();
    saveMarks({ version: 1, start, cutoffs: {}, marks: {} });
});

afterEach(() => {
    api.restore();
    localStorage.clear();
    path.name = '/feed';
});

function saveMarks(marks: ReadMarks) {
    localStorage.setItem(READ_MARKS_KEY, JSON.stringify(marks));
}

function item(id: string, feed: GuestFeedSummary, firstSeenAt: string): ItemSummary {
    return {
        id,
        feed: { id: feed.id, title: feed.title, categoryId: feed.categoryId, iconUrl: null, health: 'active' },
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

// The rows of All items as the shared list reads them, with each one's read state and a Mark as read.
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
        </>
    );
}

async function renderGuest(children: ReactNode = <Rows page={firstPage()} />) {
    const lists = Promise.resolve(guestLists({ feeds: [FEED_A, FEED_B] }, parseGuestLayouts(undefined)));

    await act(async () => {
        render(
            <Suspense fallback={<p>Loading</p>}>
                <GuestShell lists={lists} sections={[]} previews={[]} sources={[]} account={null} headerEnd={null}>
                    {children}
                </GuestShell>
            </Suspense>,
        );
    });
    await screen.findAllByRole('link', { name: /World News/, hidden: true });
}

// The sidebar's row for a category (the drawer has a copy).
function sidebarRow(name: string) {
    return screen.getAllByRole('link', { name: new RegExp(name), hidden: true })[0]!;
}

function readState(id: string) {
    return screen.getByText(`Story ${id}`).closest('li')?.getAttribute('data-read');
}

describe('GuestShell', () => {
    test('shows each category\'s unread count and All items\', asked for once per cut-off', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        await waitFor(() => expect(sidebarRow('World News').textContent).toContain('2'));
        expect(sidebarRow('All items').textContent).toContain('2');
        expect(sidebarRow('Technology').textContent).not.toMatch(/\d/);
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
        await waitFor(() => expect(sidebarRow('World News').textContent).toContain('1'));

        fireEvent.click(screen.getByRole('button', { name: 'Read a1' }));

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(sidebarRow('World News').textContent).not.toMatch(/\d/));
        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').marks.a1.isRead).toBeTrue();
    });

    test('a read in another tab reaches the rows and the counts', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();
        await waitFor(() => expect(sidebarRow('World News').textContent).toContain('2'));

        act(() => {
            saveMarks({ version: 1, start, cutoffs: {}, marks: { a1: { isRead: true, feedId: FEED_A.id, categoryId: 'world-news', firstSeenAt: firstPage().items[0]!.firstSeenAt } } });
            window.dispatchEvent(new StorageEvent('storage', { key: READ_MARKS_KEY }));
        });

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(sidebarRow('World News').textContent).toContain('1'));
        expect(sidebarRow('All items').textContent).toContain('1');
    });

    test('mark all as read takes a category to 0 at once, says so with Undo, and Undo brings it back', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS }, { body: { ...COUNTS, feeds: COUNTS.feeds.map((feed) => ({ ...feed, unread: 0 })) } });
        await renderGuest();
        await waitFor(() => expect(sidebarRow('World News').textContent).toContain('2'));

        fireEvent.click(screen.getByRole('button', { name: 'Mark World News read' }));

        await waitFor(() => expect(readState('a1')).toBe('true'));
        await waitFor(() => expect(sidebarRow('World News').textContent).not.toMatch(/\d/));
        expect(Object.keys(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').cutoffs)).toEqual(['c/world-news']);
        expect(screen.getByText('Marked as read')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Undo/ }));

        await waitFor(() => expect(readState('a1')).toBe('false'));
        await waitFor(() => expect(sidebarRow('World News').textContent).toContain('2'));
    });

    test('counts that fail show no pill and no error, and the rows still take the device\'s marks', async () => {
        api.answer('GET', '/api/guest/items/counts', { status: 400, body: { error: { code: 'invalid_input', message: 'Bad', retryable: false } } });
        await renderGuest();

        await waitFor(() => expect(readState('b1')).toBe('true'));
        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/guest/items/counts')).toBeTrue());
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(sidebarRow('All items').textContent).not.toMatch(/\d/);
        expect(sidebarRow('World News').textContent).not.toMatch(/\d/);
        expect(document.querySelector('.toast')).toBeNull();
        expect(document.body.textContent).not.toMatch(/couldn.t|try again/i);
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

        expect(screen.queryAllByRole('button', { name: 'Add feed', hidden: true })).toHaveLength(0);
        expect(screen.queryAllByRole('link', { name: /settings/i, hidden: true })).toHaveLength(0);
    });

    test('draws the error page inside the shell, with its way back to the list', async () => {
        path.name = `/c/world-news/a/${FEED_A.id}`;
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest(<ReaderError error={new Error('Boom')} retry={() => {}} />);

        expect(screen.getByRole('link', { name: 'Back to World News' })).toBeTruthy();
    });

    test('the palette\'s feeds open their own guest feed pages', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: COUNTS });
        await renderGuest();

        act(() => void fireEvent.keyDown(window, { key: 'k', ctrlKey: true }));
        fireEvent.change(screen.getByRole('combobox', { name: 'Search and jump' }), { target: { value: 'verge' } });

        const option = within(screen.getByRole('listbox', { name: 'Results' })).getByRole('option', { name: /The Verge/ });

        expect(option.textContent).toContain('Technology');

        fireEvent.click(option);

        expect(navigations.at(-1)).toBe(`/f/${FEED_B.id}`);
    });
});
