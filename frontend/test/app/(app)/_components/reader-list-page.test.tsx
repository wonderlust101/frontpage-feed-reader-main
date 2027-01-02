// ReaderListPage: the header and the list share the title, so Back to top takes focus to it; a broken feed's page shows its
// problem box, which keeps focus when Retry works and hands Unsubscribe… and Add new address… to the shell's dialogs;
// offline, it stays.

import { navigations, path, trackNavigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemCountsResponse, ItemListResponse, SubscriptionListResponse } from '@frontpage/shared';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { Activity, createElement, useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { AddFeedContext, type AddFeedOptions } from '../../../../src/app/(app)/_components/add-feed';
import { BACK_WORKING_MS } from '../../../../src/app/(app)/_components/feed-problem-box';
import { ReaderListPage } from '../../../../src/app/(app)/_components/reader-list-page';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider, useReaderNav } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { SidebarStoreProvider, useSidebarStore } from '../../../../src/app/(app)/_lib/sidebar-store';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { itemCountsQuery } from '../../../../src/features/items/items-query';
import { markCachedItems } from '../../../../src/features/items/read-sync';
import { ARTICLE_CHECK_MS } from '../../../../src/app/(app)/_hooks/use-article-check';
import { useOpenFresh } from '../../../../src/app/(app)/_hooks/use-open-fresh';
import { CATEGORIES_KEY, itemsKey } from '../../../../src/lib/query/keys';
import { createQueryClient } from '../../../../src/lib/query/client';
import type { ShellCommand } from '../../../../src/components/app-shell/search/search-results';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, found, SharedLibrary, SUBSCRIPTION_LIST, PREFERENCES, ReaderQueries } from '../../../helpers/reader';

import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';

withDom();

let readActions: ReadActionsStub = stubReadActions();

const COUNTS: ItemCountsResponse = { total: { items: 1, unread: 4 }, categories: [], feeds: [] };

let client: QueryClient;
let api: ApiStub;
let sidebar: ReturnType<typeof useSidebarStore> | undefined;
// What the shell offers in Ctrl K while the button is up.
let command: ShellCommand | null;
// What the shell's add-feed dialog was opened with.
let addFeedOpened: (AddFeedOptions | undefined)[];

// The sidebar's link to this list, as the shell hears it.
function SidebarLink() {
    const { onLinkClick } = useOpenFresh({ categories: CATEGORY_LIST.categories, feeds: SUBSCRIPTION_LIST.subscriptions });

    return (
        <div onClick={(event) => {
            onLinkClick(event);
            // The page stays: happy-dom would follow the link.
            event.preventDefault();
        }}
        >
            {createElement('a', { href: '/all' }, 'Front Page in the sidebar')}
        </div>
    );
}

function SidebarProbe() {
    const store = useSidebarStore();

    useEffect(() => {
        sidebar = store;
    });

    return null;
}

// Inside SharedLibrary, whose store the list uses.
function CommandProbe() {
    const showNews = useReaderNav((state) => state.showNews);

    useEffect(() => {
        command = showNews;
    });

    return null;
}

beforeEach(() => {
    readActions = stubReadActions();
    api = stubApi();
    addFeedOpened = [];
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
    client.setQueryData(itemCountsQuery.queryKey, COUNTS);
});

afterEach(() => {
    jest.useRealTimers();
    api.restore();
    client.clear();
    document.cookie = 'frontpage-unread-only=; max-age=0; path=/';
    Reflect.deleteProperty(navigator, 'onLine');
    // The query cache's own online flag is shared by every test file.
    onlineManager.setOnline(true);
});

function page(scope: Parameters<typeof ReaderListPage>[0]['scope'], title: string, first: Promise<ItemListResponse | null> = firstPage(), shown = true) {
    return (
        <ReaderQueries client={client}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
                    <ReaderNavStoreProvider>
                        <AddFeedContext value={(options) => addFeedOpened.push(options)}>
                            <ReadActionsContext value={readActions.actions}>
                                <SidebarProbe />
                                <SidebarLink />
                                <SharedLibrary>
                                    <CommandProbe />
                                    <Activity mode={shown ? 'visible' : 'hidden'}>
                                        <ReaderListPage scope={scope} title={title} color="var(--color-field-lemon)" firstPage={first} unreadOnly={false} />
                                    </Activity>
                                </SharedLibrary>
                            </ReadActionsContext>
                        </AddFeedContext>
                    </ReaderNavStoreProvider>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

function renderPage(scope: Parameters<typeof ReaderListPage>[0]['scope'], title: string, first: Promise<ItemListResponse | null> = firstPage()) {
    return render(page(scope, title, first));
}

function itemPage(...titles: string[]): ItemListResponse {
    return {
        items: titles.map((title) => ({ id: title, shortId: title.replaceAll(' ', '-'), feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active', language: null }, title, url: null, author: null, summary: '', imageUrl: null, publishedAt: null, sortAt: new Date().toISOString(), firstSeenAt: new Date().toISOString(), hasFullContent: false, isLinkOnly: false, discussionUrl: null, isRead: false })),
        nextCursor: null,
        asOf: new Date().toISOString(),
        hasPictures: null,
    };
}

// Read a second before the test's other pages, which are later reads.
function firstPage(): Promise<ItemListResponse> {
    const before = new Date(Date.now() - 1000).toISOString();
    const page = itemPage('Styling scrollbars');
    const value = { ...page, items: page.items.map((item) => ({ ...item, sortAt: before })), asOf: before };

    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

// The sidebar's counts, read again: `more` articles since.
async function arrive(more: number) {
    await act(async () => {
        client.setQueryData(CATEGORIES_KEY, { ...CATEGORY_LIST, unreadTotal: CATEGORY_LIST.unreadTotal + more, itemTotal: CATEGORY_LIST.itemTotal + more });
    });
}

// The rows, by the last part of their links.
const rows = () => screen.getAllByRole('article').map((row) => row.querySelector('h3 a')?.getAttribute('href')?.split('/').at(-1));

function brokenFeed(health: 'error' | 'dead' = 'error', siteUrl: string | null = null): SubscriptionListResponse {
    return {
        subscriptions: SUBSCRIPTION_LIST.subscriptions.map((entry) =>
            entry.feedId === 'f-css' ? { ...entry, health, siteUrl, lastError: { code: 'timeout', message: 'Timed out', upstreamStatus: null, retryable: true } } : entry,
        ),
    };
}

function quietFeed(): SubscriptionListResponse {
    return { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((entry) => (entry.feedId === 'f-css' ? { ...entry, health: 'stale' } : entry)) };
}

function goOffline() {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    window.dispatchEvent(new Event('offline'));
}

// Retry for f-css answers that it works; the reload that follows reads the list and its counts again.
function answerRetryWorks(held = false) {
    api.answer('POST', '/api/subscriptions/s-css/retry', { held, body: { subscription: SUBSCRIPTION_LIST.subscriptions[0] } });
    answerEmpty();
    api.answer('GET', '/api/categories', { body: { ...CATEGORY_LIST, counts: COUNTS } });
}

// The sidebar's counts here say otherwise, so an empty list asks again, and again if it's shown again.
function answerEmpty() {
    const empty = { body: { items: [], nextCursor: null, asOf: new Date().toISOString() } };

    api.answer('GET', '/api/items', empty, empty, empty);
}

describe('ReaderListPage', () => {
    test('2 arrive while the list is open: Show puts them first, and asks for nothing more', async () => {
        api.answer('GET', '/api/items', { body: itemPage('New 2', 'New 1', 'Styling scrollbars') });
        renderPage({ kind: 'all' }, 'Front Page');
        await arrive(2);

        const show = await screen.findByRole('button', { name: 'Show 2 New Articles' });

        expect(rows()).toEqual(['Styling-scrollbars']);
        await act(async () => fireEvent.click(show));

        await waitFor(() => expect(rows()).toEqual(['New-2', 'New-1', 'Styling-scrollbars']));
        expect(screen.queryByRole('button', { name: /New Article/ })).toBeNull();
        expect(api.requests).toHaveLength(1);
        expect(document.activeElement === screen.getByRole('heading', { level: 1 })).toBe(true);

        // Marked, each until it is read.
        const marks = () => screen.getAllByRole('article').map((row) => row.querySelector('.dot-and-time')?.parentElement?.textContent?.includes('New'));

        expect(marks()).toEqual([true, true, false]);
        await act(async () => markCachedItems(client, ['New 2'], true));
        await waitFor(() => expect(marks()).toEqual([false, true, false]));
    });

    test('while the button is up, Ctrl K has it too, and it does the same', async () => {
        api.answer('GET', '/api/items', { body: itemPage('New 2', 'New 1', 'Styling scrollbars') });
        renderPage({ kind: 'all' }, 'Front Page');
        expect(command).toBeNull();
        await arrive(2);
        await waitFor(() => expect(command?.label).toBe('Show 2 New Articles'));
        await act(async () => command?.run());

        await waitFor(() => expect(rows()).toEqual(['New-2', 'New-1', 'Styling-scrollbars']));
        expect(document.activeElement === screen.getByRole('heading', { level: 1 })).toBe(true);
        await waitFor(() => expect(command).toBeNull());
    });

    test('Mark as Read counts out the articles waiting behind the button, dismissed or not', async () => {
        api.answer('GET', '/api/items', { body: itemPage('New 2', 'New 1', 'Styling scrollbars') });
        renderPage({ kind: 'all' }, 'Front Page');

        const label = () => document.querySelector('[data-mark-all-read] span')?.textContent;

        expect(label()).toBe('Mark 4 as Read');
        await arrive(2);
        fireEvent.click(await screen.findByRole('button', { name: 'Dismiss new articles' }));
        await waitFor(() => expect(document.querySelectorAll('.new-articles')).toHaveLength(0));
        expect(label()).toBe('Mark 4 as Read');

        // Dismissed, nothing looks for later ones, so how many wait isn't known any more.
        await arrive(5);
        await waitFor(() => expect(label()).toBe('Mark as Read'));
    });

    test('dismissed, it stays away as more arrive, and pressing the list in the sidebar loads them', async () => {
        api.answer('GET', '/api/items', { body: itemPage('New 1', 'Styling scrollbars') }, { body: itemPage('New 3', 'New 2', 'New 1', 'Styling scrollbars') });
        renderPage({ kind: 'all' }, 'Front Page');
        await arrive(1);
        fireEvent.click(await screen.findByRole('button', { name: 'Dismiss new articles' }));
        await arrive(3);

        expect(screen.queryByRole('button', { name: /New Article/ })).toBeNull();
        expect(api.requests).toHaveLength(1);

        await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Front Page in the sidebar' })));

        await waitFor(() => expect(rows()).toHaveLength(4));
        expect(api.requests).toHaveLength(2);
        expect(screen.queryByRole('button', { name: /New Article/ })).toBeNull();
    });

    test('while it is open, asks for the sidebar\'s counts every 15 minutes', async () => {
        // At noon: past midnight the rows move under another day, and one of them reads the feeds again.
        jest.useFakeTimers({ now: new Date('2026-12-27T12:00:00.000Z') });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        renderPage({ kind: 'all' }, 'Front Page');
        await act(async () => {
            jest.advanceTimersByTime(ARTICLE_CHECK_MS);

            // The answer lands in promises and the cache tells its readers from a timer: both run dry before the clock goes.
            for (let turn = 0; turn < 20; turn += 1) {
                await Promise.resolve();
                jest.advanceTimersByTime(0);
            }
        });

        expect(api.requests.map((request) => request.path)).toEqual(['/api/categories']);
    });

    test('a category renamed while its page is open: the address follows its new slug', async () => {
        trackNavigations();
        path.name = '/category/design';
        renderPage({ kind: 'category', id: 'design', slug: 'design' }, 'Design');

        act(() => {
            client.setQueryData(CATEGORIES_KEY, { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((c) => (c.id === 'design' ? { ...c, name: 'Craft', slug: 'craft' } : c)) });
        });

        await waitFor(() => expect(navigations.length).toBe(1));
        expect(navigations).toEqual(['/category/craft']);
        path.name = '/all';
    });

    test('the Unread capsule filters the list, remembers it in a cookie, and an empty result is caught up', async () => {
        api.answer('GET', '/api/items', { body: { items: [], nextCursor: null, asOf: new Date().toISOString() } });
        api.answer('GET', '/api/items', { body: { items: [], nextCursor: null, asOf: new Date().toISOString() } });

        renderPage({ kind: 'all' }, 'Front Page');

        const capsule = screen.getByRole('button', { name: 'Show unread only', pressed: false });

        // Its visible word is in its name (WCAG 2.5.3), and it says what it remembers.
        expect(capsule.textContent).toBe('Unread');
        expect(capsule.getAttribute('title')).toBe('Shows only unread articles. Remembered on this device.');

        fireEvent.click(capsule);

        expect(capsule.getAttribute('aria-pressed')).toBe('true');
        expect(document.cookie).toContain('frontpage-unread-only=1');
        await waitFor(() => expect(screen.getByRole('heading', { name: 'You’ve Read Everything' }).textContent).toBe('You’ve Read Everything'));

        fireEvent.click(screen.getByRole('button', { name: 'Show Read Articles' }));

        expect(document.cookie).toContain('frontpage-unread-only=0');
        expect(screen.getByRole('heading', { level: 3, name: 'Unread, Styling scrollbars' }).textContent).toContain('Styling scrollbars');
    });

    test('the Unread filter switched off and on again reads the list anew: what was read since goes, what was marked unread comes', async () => {
        const filtered = itemPage('Styling scrollbars', 'Second');
        const later = itemPage('Second', 'Marked unread');

        api.answer('GET', '/api/items', { body: filtered }, { held: true, body: later });
        renderPage({ kind: 'all' }, 'Front Page');
        // Another list's, from when the filter was last on there.
        client.setQueryData(itemsKey({ kind: 'feed', id: 'f-css' }, true), { pages: [itemPage('Only one')], pageParams: [null] });

        const press = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Show unread only' })));

        await press();
        await waitFor(() => expect(rows()).toEqual(['Styling-scrollbars', 'Second']));
        act(() => markCachedItems(client, ['Styling scrollbars'], true));
        // Read while the filter is on, it stays where it is.
        expect(rows()).toEqual(['Styling-scrollbars', 'Second']);

        await press();
        await press();
        // Before the answer: nothing goes away under the reader once it comes.
        expect(rows()).toEqual(['Second']);
        expect(client.getQueryState(itemsKey({ kind: 'feed', id: 'f-css' }, true))?.isInvalidated).toBe(true);
        await act(async () => api.release());
        await waitFor(() => expect(rows()).toEqual(['Second', 'Marked-unread']));
        expect(api.requests.filter((request) => request.path === '/api/items')).toHaveLength(2);
    });

    test('a list shown again follows the Unread filter as it was last set, on whichever list', async () => {
        api.answer('GET', '/api/items', ...Array.from({ length: 2 }, () => ({ body: { items: [], nextCursor: null, asOf: new Date().toISOString() } })));

        const first = firstPage();
        const { rerender } = render(page({ kind: 'all' }, 'Front Page', first));

        rerender(page({ kind: 'all' }, 'Front Page', first, false));
        document.cookie = 'frontpage-unread-only=1; path=/';
        rerender(page({ kind: 'all' }, 'Front Page', first));

        expect(screen.getByRole('button', { name: 'Show unread only' }).getAttribute('aria-pressed')).toBe('true');
        await screen.findByRole('heading', { name: 'You’ve Read Everything' });
    });

    test('with Media set, the server draws the list in Media: its skeleton too, whether the first page is in or not', () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: { preferences: { layout: 'media', uncategorizedLayout: null, isLayoutPicked: true, seen: [] } } });

        const skeletons = [firstPage(), new Promise<null>(() => {})].map((first) => {
            const host = document.createElement('div');

            host.innerHTML = renderToString(page({ kind: 'all' }, 'Front Page', first));

            return host.querySelector<HTMLElement>('[role="status"][data-layout]')?.dataset.layout;
        });

        expect(skeletons).toEqual(['media', 'media']);
    });

    // The account offer is a guest's: a reader's finished list has none.
    test('a reader\'s list has no account offer', () => {
        renderPage({ kind: 'category', id: 'design', slug: 'design' }, 'Design');

        expect(screen.getByText('That’s Everything')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'With an Account' })).toBeNull();
    });

    // Quiet is a guest's state (their pages go back 30 days); a reader's empty feed waits for its articles.
    test('a reader\'s empty feed is neither quiet nor "No articles in the last 30 days"', async () => {
        client.setQueryData(itemCountsQuery.queryKey, { total: { items: 0, unread: 0 }, categories: [], feeds: [{ feedId: 'f-css', categoryId: 'design', items: 0, unread: 0 }] });

        const empty: ItemListResponse = { items: [], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };

        // The sidebar's counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: empty });

        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks', Object.assign(Promise.resolve(empty), { status: 'fulfilled', value: empty }));

        await waitFor(() => expect(screen.queryByRole('heading', { name: 'No Articles Yet' }) !== null).toBeTrue());
        expect(screen.queryByText('Quiet lately')).toBeNull();
        expect(screen.queryByText('No articles in the last 30 days')).toBeNull();
    });

    test('shows the header with its counts over the list, and Back to top focuses the title', () => {
        const { container } = renderPage({ kind: 'all' }, 'Front Page');

        expect(container.querySelector('header > div > p')?.textContent).toBe('4 unread · 1 article');
        expect(screen.getByRole('heading', { level: 3, name: 'Unread, Styling scrollbars' })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Back to Top/ }));

        expect(document.activeElement === screen.getByRole('heading', { level: 1, name: 'Front Page' })).toBe(true);
    });

    test('a broken feed shows its problem box above the list, and no chip in the header', () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });

        const { container } = renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        const region = screen.getByRole('region', { name: 'This Site Isn’t Answering' });

        expect(region.compareDocumentPosition(screen.getByRole('article')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(container.querySelector('header > div > p')?.textContent ?? '').not.toContain('Can’t reach');
    });

    test('a working feed has no problem box and no quiet note', () => {
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');

        expect(screen.queryByRole('region')).toBeNull();
        expect(screen.queryByText(/Nothing’s broken/)).toBeNull();
    });

    test('a quiet feed says nothing is broken above the list, offline too', () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: quietFeed(), preferences: PREFERENCES });
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');

        const note = screen.getByText(/Nothing’s broken/);

        expect(note.textContent).toMatch(/^Quiet since [A-Z][a-z]+ \d+\. Nothing’s broken, and we’ll keep checking\.$/);
        expect(screen.getByRole('link', { name: 'Manage in Settings' })).toBeTruthy();
        expect(note.compareDocumentPosition(screen.getByRole('article')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.queryByRole('region')).toBeNull();

        act(goOffline);

        expect(screen.getByText(/Nothing’s broken/)).toBeTruthy();
    });

    // "This feed is back." already says it works; the note would say it twice.
    test('a feed that a retry brought back quiet shows the box, not the quiet note', async () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        api.answer('POST', '/api/subscriptions/s-css/retry', { body: { subscription: { ...SUBSCRIPTION_LIST.subscriptions[0], health: 'stale' } } });
        answerEmpty();
        api.answer('GET', '/api/categories', { body: { ...CATEGORY_LIST, counts: COUNTS } });
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Check Again' })));

        await screen.findByRole('region', { name: 'This Feed Is Back' });
        expect(screen.queryByText(/Nothing’s broken/)).toBeNull();
    });

    // The sidebar's dialog confirms it, goes home and offers Undo.
    test("a dead feed's Unsubscribe… asks the sidebar to confirm unsubscribing from it", () => {
        const subscriptions = brokenFeed('dead');

        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions, preferences: PREFERENCES });
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }));

        expect(sidebar?.getState().unsubscribing).toEqual(found(subscriptions.subscriptions.find((entry) => entry.feedId === 'f-css')));
    });

    // The address comes from the feed: only a web one is filled in.
    test.each([
        ['https://site.example', 'https://site.example'],
        ['javascript:alert(1)', ''],
    ])('a dead feed’s Add new address… opens the add-feed dialog on its category, with its site %p filled in, offering to replace it', (siteUrl, address) => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed('dead', siteUrl), preferences: PREFERENCES });
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        fireEvent.click(screen.getByRole('button', { name: 'Find New Address' }));

        expect(addFeedOpened).toEqual([{ categoryId: 'design', address, replaces: { subscriptionId: 's-css', title: 'CSS-Tricks' } }]);
    });

    test('when Retry works, focus moves from Retry to the box, so it is not lost with the button', async () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        answerRetryWorks();
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');

        const retry = screen.getByRole('button', { name: 'Check Again' });

        retry.focus();
        await act(async () => void fireEvent.click(retry));

        const box = await screen.findByRole('region', { name: 'This Feed Is Back' });

        // The only Retry left is the unseen ghost's, which nothing can reach.
        expect(screen.getByRole('button', { name: 'Check Again' }).closest('[inert]')).toBeTruthy();
        expect(document.activeElement).toBe(box);
    });

    test('after a check works, the broken card is still there for the new one to shrink from, as an unseen ghost', async () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        answerRetryWorks();
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Check Again' })));

        const box = await screen.findByRole('region', { name: 'This Feed Is Back' });

        expect(box.querySelector('[inert]')?.textContent).toContain('This Site Isn’t Answering');
    });

    test('"This Feed Is Back" leaves by itself, and the focus it had moves to the page title', async () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        answerRetryWorks();
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Check Again' })));
        await screen.findByRole('region', { name: 'This Feed Is Back' });
        await waitFor(() => expect(screen.queryByRole('region') === null).toBe(true), { timeout: BACK_WORKING_MS + 1500 });

        expect(document.activeElement === screen.getByRole('heading', { level: 1, name: 'CSS-Tricks' })).toBe(true);
    }, 10_000);

    // The broken status is a new object on every render; the snapshot keys on the subscription, so it settles.
    test('a broken feed renders again and again without looping', () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });

        const first = firstPage();
        const { rerender } = render(page({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks', first));

        expect(() => {
            for (let i = 0; i < 5; i++)
                rerender(page({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks', first));
        }).not.toThrow();
        expect(screen.getByRole('region', { name: 'This Site Isn’t Answering' }).querySelector('[inert]')).toBeNull();
    });

    test('when a retry finds a problem Retry can\'t fix, focus moves from Retry to the box, so it is not lost with the button', async () => {
        const subscriptions = brokenFeed();
        const stopped = { ...subscriptions.subscriptions[0], lastError: { code: 'too_large', message: 'Too large', upstreamStatus: null, retryable: false } };

        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions, preferences: PREFERENCES });
        api.answer('POST', '/api/subscriptions/s-css/retry', { body: { subscription: stopped } });
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');

        const retry = screen.getByRole('button', { name: 'Check Again' });

        retry.focus();
        await act(async () => void fireEvent.click(retry));

        await screen.findByRole('button', { name: 'Find New Address' });
        expect(screen.queryByRole('button', { name: 'Check Again' })).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('region', { name: 'This Feed Is Too Big to Load' }));
    });

    test('when Retry works after the reader moved on, focus stays where they put it', async () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        answerRetryWorks(true);
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');

        const retry = screen.getByRole('button', { name: 'Check Again' });
        const title = screen.getByRole('heading', { level: 1, name: 'CSS-Tricks' });

        retry.focus();
        await act(async () => void fireEvent.click(retry));
        title.focus();
        await act(async () => api.release());

        await screen.findByRole('region', { name: 'This Feed Is Back' });
        expect(document.activeElement).toBe(title);
    });

    test('a page hidden and shown again after Retry worked leaves focus alone', async () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        answerRetryWorks();

        const first = firstPage();
        const { rerender } = render(page({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks', first));

        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Check Again' })));
        await screen.findByRole('region', { name: 'This Feed Is Back' });
        rerender(page({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks', first, false));
        (document.activeElement as HTMLElement | null)?.blur();
        rerender(page({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks', first, true));

        expect(document.activeElement).toBe(document.body);
    });

    // The yellow bar says it at the page's foot (status-bar.test.tsx), so nothing above the list comes or goes.
    test('offline, the problem box stays where it is', () => {
        seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: brokenFeed(), preferences: PREFERENCES });
        renderPage({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        act(goOffline);

        expect(screen.getByRole('region', { name: 'This Site Isn’t Answering' })).toBeTruthy();
    });
});
