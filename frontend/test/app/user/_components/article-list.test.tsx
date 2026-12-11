// ArticleList: the skeleton in server HTML, then the folders of rows; Load more and auto-load, their announcement and
// focus; bylines, times and health from the cache and clock; the cached list first; a failed first page read again.

import '../../../helpers/popover';
import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemCountsResponse, ItemListResponse, ItemSummary, SubscriptionListResponse } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, setSystemTime, test } from 'bun:test';
import { Activity, Suspense, useEffect, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { ArticleList } from '../../../../src/app/user/_components/article-list';
import { seedReaderCache } from '../../../../src/app/user/_components/reader-session';
import { ReaderNavStoreProvider, useReaderNavStore } from '../../../../src/app/user/_lib/reader-nav-store';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { itemCountsQuery, itemsKey, type ItemScope } from '../../../../src/features/items/items-query';
import { readerSubscriptionsReducer } from '../../../../src/features/subscriptions/reader-subscriptions';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { CATEGORY_LIST, found, subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

import { ReadActionsContext } from '../../../../src/app/user/_lib/shared-library';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';

withDom();

let readActions: ReadActionsStub = stubReadActions();

const ALL: ItemScope = { kind: 'all' };
const LEMON = 'var(--color-field-lemon)';
const NOW = Date.now();
const FEEDS = { 'f-css': { title: 'CSS-Tricks', categoryId: 'design' }, 'f-misc': { title: 'Misc', categoryId: null } };
const COUNTS: ItemCountsResponse = { total: { items: 60, unread: 4 }, categories: [], feeds: [] };

let api: ApiStub;
let client: QueryClient;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;
let readerNav: ReturnType<typeof useReaderNavStore> | undefined;

beforeEach(() => {
    readActions = stubReadActions();
    api = stubApi();
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST });
    client.setQueryData(itemCountsQuery.queryKey, COUNTS);
});

afterEach(() => {
    jest.useRealTimers();
    setSystemTime();
    api.restore();
    client.clear();
    restoreGlobals();
    resetIntersections();
    Reflect.deleteProperty(navigator, 'onLine');
});

// Article n, n seconds old, so a page stays in one folder.
function item(n: number, feedId: keyof typeof FEEDS = 'f-css'): ItemSummary {
    const sortAt = new Date(NOW - n * 1000).toISOString();

    return {
        id: `a${n}`,
        feed: { id: feedId, iconUrl: null, health: 'active', ...FEEDS[feedId] },
        title: `Article ${n}`,
        url: `https://example.test/${n}`,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: sortAt,
        sortAt,
        hasFullContent: false,
        isRead: false,
    };
}

function page(items: ItemSummary[], nextCursor: string | null = null): ItemListResponse {
    return { items, nextCursor, asOf: new Date().toISOString(), hasPictures: null };
}

function articles(from: number, count: number): ItemSummary[] {
    return Array.from({ length: count }, (_, index) => item(from + index));
}

// A promise React reads at once, as it does one the server already streamed.
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

function Probe() {
    const store = useFeedbackStore();
    const nav = useReaderNavStore();

    useEffect(() => {
        feedback = store;
        readerNav = nav;
    });

    return null;
}

function Session({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={client}>
            <FeedbackProvider>
                <ReadActionsContext value={readActions.actions}>
                    <ReaderNavStoreProvider>
                        <Probe />
                        <Suspense fallback={<p>Waiting for the server</p>}>{children}</Suspense>
                    </ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        </QueryClientProvider>
    );
}

function list(scope: ItemScope, firstPage: Promise<ItemListResponse | null>, name = 'All items') {
    return <ArticleList scope={scope} name={name} color={LEMON} firstPage={firstPage} titleRef={{ current: null }} />;
}

async function settle() {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));
}

function renderList(scope: ItemScope, firstPage: Promise<ItemListResponse | null>) {
    return render(list(scope, firstPage), { wrapper: Session });
}

describe('ArticleList', () => {
    test('renders the skeleton in server HTML', () => {
        const html = renderToString(<Session>{list(ALL, settled(page(articles(1, 30), 'c1')))}</Session>);

        expect(html).toContain('Loading articles');
        expect(html).not.toContain('Article 1');
    });

    test('a feed page\'s skeleton has no byline, as its rows have none', () => {
        const html = renderToString(<Session>{list({ kind: 'feed', id: 'f-css' }, settled(page(articles(1, 30))), 'CSS-Tricks')}</Session>);

        expect(html).toContain('Loading articles');
        // The attribute, not the wide column's has-[[data-byline]…] class names.
        expect(html).not.toContain(' data-byline=');
        expect(renderToString(<Session>{list(ALL, settled(page(articles(1, 30))))}</Session>)).toContain(' data-byline=');
    });

    test('after mount, Load more appends 30, announces "30 more articles", then focuses the first new title', async () => {
        api.answer('GET', '/api/items', { body: page(articles(31, 30), 'c2') });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        const button = screen.getByRole('button', { name: 'Load 30 more' });
        let focusedWhenSaid: Element | null = null;

        feedback?.subscribe((state, before) => {
            if (state.said !== before.said)
                focusedWhenSaid = document.activeElement;
        });
        expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('30 shown');

        button.focus();
        fireEvent.click(button);

        await waitFor(() => expect(document.activeElement === screen.getByRole('link', { name: 'Unread, Article 31' })).toBe(true));
        expect(feedback?.getState().said.message).toBe('30 more articles');
        expect(focusedWhenSaid === button).toBe(true);
        expect(screen.getAllByRole('article')).toHaveLength(60);
        expect(screen.getByRole('heading', { level: 2, name: /60 shown$/ })).toBeTruthy();
    });

    test('a page that lands after the reader moved focus elsewhere is said, but leaves focus where it is', async () => {
        api.answer('GET', '/api/items', { held: true, body: page(articles(31, 30), 'c2') });
        render(
            <>
                <input aria-label="Rename" />
                {list(ALL, settled(page(articles(1, 30), 'c1')))}
            </>,
            { wrapper: Session },
        );

        const button = screen.getByRole('button', { name: 'Load 30 more' });
        const input = screen.getByRole('textbox', { name: 'Rename' });

        button.focus();
        fireEvent.click(button);
        input.focus();
        api.release();

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(60));
        await settle();

        expect(document.activeElement === input).toBe(true);
        expect(feedback?.getState().said.message).toBe('30 more articles');
    });

    test('a page that lands while the list is hidden neither speaks nor moves focus when it shows again', async () => {
        function Page({ shown }: { shown: boolean }) {
            return (
                <Session>
                    <Activity mode={shown ? 'visible' : 'hidden'}>{list(ALL, settled(page(articles(1, 30), 'c1')))}</Activity>
                </Session>
            );
        }

        api.answer('GET', '/api/items', { held: true, body: page(articles(31, 30), 'c2') });

        const { rerender } = render(<Page shown />);
        const button = screen.getByRole('button', { name: 'Load 30 more' });

        button.focus();
        fireEvent.click(button);
        rerender(<Page shown={false} />);
        // Hiding cancels the read; the page arriving another way (another tab's write, say) is drawn while hidden.
        act(() => client.setQueryData(itemsKey(ALL), { pages: [page(articles(1, 30), 'c1'), page(articles(31, 30), 'c2')], pageParams: [null, 'c1'] }));
        api.release();
        await settle();
        rerender(<Page shown />);
        await settle();

        expect(screen.getAllByRole('article')).toHaveLength(60);
        expect(feedback?.getState().said.message).toBe('');
        expect(document.activeElement?.closest('article')).toBeNull();
    });

    test('an article repeated across pages shows once', async () => {
        api.answer('GET', '/api/items', { body: page([item(30), ...articles(31, 29)]) });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        fireEvent.click(screen.getByRole('button', { name: 'Load 30 more' }));

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(59));
        expect(screen.getAllByRole('link', { name: 'Unread, Article 30' })).toHaveLength(1);
        expect(screen.getByRole('heading', { level: 2, name: /59 articles$/ })).toBeTruthy();
        expect(screen.getByText("That's everything")).toBeTruthy();
    });

    test("filtered to unread, the end counts what's still unread, then says caught up", async () => {
        // The sidebar has 3 unread in Design; the list loaded 2 rows, one read here since.
        const design: ItemScope = { kind: 'category', id: 'design' };
        const { rerender } = render(
            <ArticleList scope={design} unreadOnly name="Design" color={LEMON} firstPage={settled(page([item(1), { ...item(2), isRead: true }]))} titleRef={{ current: null }} />,
            { wrapper: Session },
        );

        await waitFor(() => expect(screen.getByText("That's everything")).toBeTruthy());
        expect(screen.getByText(/^3 unread/)).toBeTruthy();
        expect(screen.queryByText(/articles ·/)).toBeNull();

        act(() => client.setQueryData(['categories'], { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, unread: 0 })) }));
        rerender(<ArticleList scope={design} unreadOnly name="Design" color={LEMON} firstPage={settled(null)} titleRef={{ current: null }} />);

        await waitFor(() => expect(screen.getByText(/^You're all caught up/)).toBeTruthy());
    });

    test('a failed Load more keeps the rows, offers Try again and says it failed', async () => {
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: 'Boom', retryable: false } } });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        const button = screen.getByRole('button', { name: 'Load 30 more' });

        fireEvent.click(button);

        await waitFor(() => expect(button.textContent).toBe('Try again'));
        expect(feedback?.getState().said.message).toBe("Couldn't load more.");
        expect(screen.getAllByRole('article')).toHaveLength(30);
    });

    test('scrolling Load more into view loads the next page, says so, and leaves focus where it was', async () => {
        setGlobal('IntersectionObserver', FakeIntersectionObserver);
        api.answer('GET', '/api/items', { body: page(articles(31, 30), 'c2') });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        act(() => intersect());

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(60));
        await settle();

        expect(feedback?.getState().said.message).toBe('30 more articles');
        expect(document.activeElement === document.body).toBe(true);
    });

    test('an auto-load that lands while Load more has focus moves focus to the first new row', async () => {
        setGlobal('IntersectionObserver', FakeIntersectionObserver);
        api.answer('GET', '/api/items', { held: true, body: page(articles(31, 30), 'c2') });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        act(() => intersect());
        screen.getByRole('button', { name: /Load|Loading/ }).focus();
        api.release();

        await waitFor(() => expect(document.activeElement === screen.getByRole('link', { name: 'Unread, Article 31' })).toBe(true));
    });

    test('two quick sightings of Load more make one request', async () => {
        setGlobal('IntersectionObserver', FakeIntersectionObserver);
        api.answer('GET', '/api/items', { held: true, body: page(articles(31, 30), 'c2') });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        act(() => {
            intersect();
            intersect();
        });
        api.release();

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(60));
        expect(api.requests).toHaveLength(1);
    });

    // Offline, or a page the server can't give: one try, then the reader decides, so there's no request loop.
    test('a failed auto-load leaves Try again and asks no more on its own', async () => {
        setGlobal('IntersectionObserver', FakeIntersectionObserver);
        Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
        api.answer('GET', '/api/items', { networkError: true });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        act(() => intersect());

        const button = await screen.findByRole('button', { name: 'Try again' });

        act(() => intersect());
        await settle();

        expect(api.requests).toHaveLength(1);
        expect(button.textContent).toBe('Try again');
        expect(feedback?.getState().said.message).toBe("Couldn't load more.");
    });

    test("the feed page's rows have no feed sticker or name", () => {
        renderList({ kind: 'feed', id: 'f-css' }, settled(page(articles(1, 2))));

        for (const article of screen.getAllByRole('article')) {
            expect(article.textContent).not.toContain('CSS-Tricks');
            expect(found(article.querySelector('[data-byline]') ?? undefined).childNodes.length).toBe(0);

            // Only the read dot's mark and the title's height-holding copy are hidden; no sticker. Compared as text, not elements.
            const hidden = [...article.querySelectorAll('[aria-hidden="true"]')].filter((element) => !element.closest('time, .read-dot') && !element.closest('h3'));

            expect(hidden.map((element) => element.outerHTML)).toEqual([]);
        }
    });

    test("a day folder's pill counts its unread rows, and a read row's dot and title say it is read", () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1), { ...item(2), isRead: true }])));

        const folder = screen.getByRole('heading', { level: 2, name: /1 unread of 2 articles$/ });

        expect(folder.querySelector('[aria-hidden="true"]')?.textContent).toBe('1');
        expect(screen.getByRole('link', { name: 'Article 2' }).closest('h3')?.classList.contains('font-normal')).toBe(true);
        // The dot is a mark, not a control: shown while unread, an empty slot once read, and silent (the title says "Unread,").
        expect([...document.querySelectorAll('.read-dot')].map((dot) => [dot.getAttribute('aria-hidden'), dot.hasAttribute('data-read')])).toEqual([
            ['true', false],
            ['true', true],
        ]);
        expect(screen.queryAllByRole('button', { name: /^Unread/ })).toHaveLength(0);
    });

    test('with every row read, the pill is empty and the folder says only its size', () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([{ ...item(1), isRead: true }])));

        const folder = screen.getByRole('heading', { level: 2, name: /1 article$/ });

        expect(folder.querySelector('[aria-hidden="true"]')?.textContent).toBe('');
    });

    test('one h2 per day bucket, in order, with the pill and stripe', () => {
        jest.useFakeTimers();
        // Local noon, so a day back is Yesterday in any zone.
        setSystemTime(new Date(2026, 11, 10, 12, 0, 0));

        const at = (n: number, y: number, m: number, d: number) => ({ ...item(n), sortAt: new Date(y, m, d, 12, 0, 0).toISOString() });

        renderList({ kind: 'all' }, settled(page([at(1, 2026, 11, 10), at(2, 2026, 11, 9), at(3, 2026, 9, 15)])));

        const headings = screen.getAllByRole('heading', { level: 2 });

        expect(headings.map((heading) => heading.querySelector('span')?.textContent)).toEqual(['Today', 'Yesterday', 'October']);
        expect(headings.map((heading) => heading.querySelector('[aria-hidden="true"]')?.textContent)).toEqual(['1', '1', '1']);
        expect(headings[0]!.style.borderBottomColor).toBe('var(--color-field-lemon)');
    });

    test('on a category page the stripe is the page colour', () => {
        render(<ArticleList scope={{ kind: 'category', id: 'design' }} name="Design" color="rebeccapurple" firstPage={settled(page([item(1)]))} titleRef={{ current: null }} />, { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2 }).style.borderBottomColor).toBe('rebeccapurple');
    });

    test("the row menu's read item is a verb with no state mark beside it", async () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1), { ...item(2), isRead: true }])));

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as read' }).length).toBe(1));

        // The dot only ever shows state; a mark beside a verb read as its opposite.
        expect(screen.getByRole('menuitem', { name: 'Mark as read' }).querySelector('.rounded-full') === null).toBe(true);
    });

    test('a copy the browser refuses says so on screen, not only to a screen reader', async () => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } });

        try {
            renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

            act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
            await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Copy link' }).length).toBe(1));
            act(() => screen.getByRole('menuitem', { name: 'Copy link' }).click());

            await waitFor(() => expect(feedback?.getState().queue.shown?.lead).toBe("Couldn't copy"));
            expect(feedback?.getState().queue.shown?.tone).toBe('error');
        } finally {
            Reflect.deleteProperty(navigator, 'clipboard');
        }
    });

    test("the row menu's Mark as read marks it read", async () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as read' }).length).toBe(1));
        act(() => screen.getByRole('menuitem', { name: 'Mark as read' }).click());

        expect(readActions.marks).toEqual([{ ids: ['a1'], isRead: true }]);
        // Focus returns to "⋯", whose name doesn't change: the result is said instead.
        await waitFor(() => expect(feedback?.getState().said.message).toBe('Marked as read: Article 1'));
    });

    test('the title links to the reader in the same tab', () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

        const link = screen.getByRole('link', { name: 'Unread, Article 1' });

        expect(link.getAttribute('href')).toBe('/user/c/design/a/a1');
        expect(link.hasAttribute('target')).toBe(false);
        expect(screen.queryByText('(opens in new tab)')).toBeNull();
    });

    // Open original lives in the row's menu: no row has a stamp, and a row without a safe link has no Open original.
    test('rows have no Postmark; the menu opens the original only where there is a safe link', async () => {
        renderList(ALL, settled(page([item(1), { ...item(2), url: 'javascript:alert(1)' }, { ...item(3), url: null }])));

        const [, scripted, linkless] = screen.getAllByRole('listitem').filter((row) => row.querySelector('article'));

        expect(screen.queryAllByRole('link', { name: /Open original/ }).length).toBe(0);
        expect(within(found(scripted)).getByText('No link to the original')).toBeTruthy();
        // Every row opens the reader, with or without a link to the original.
        expect(within(found(linkless)).getByRole('link', { name: 'Unread, Article 3' }).getAttribute('href')).toBe('/user/a/a3');

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: /^Open original/ }).length).toBe(1));
        act(() => screen.getByRole('button', { name: 'Actions for Article 3' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as read' }).length).toBe(1));
        expect(screen.queryAllByRole('menuitem', { name: /^Open original/ }).length).toBe(0);
    });

    test('the Open sticker is gone', () => {
        renderList(ALL, settled(page([item(1)])));

        expect(screen.queryByText('Open')).toBeNull();
    });

    test("the byline's feed name links to its feed page and ends with the forward icon", () => {
        renderList(ALL, settled(page([item(1)])));

        const link = within(screen.getByRole('article')).getByRole('link', { name: 'CSS-Tricks' });

        expect(link.getAttribute('href')).toBe('/user/f/f-css');
        expect(link.lastElementChild?.tagName.toLowerCase()).toBe('svg');
        expect(link.lastElementChild?.getAttribute('aria-hidden')).toBe('true');
        // The byline lets taps through to the title; its links take them back.
        expect(link.classList.contains('pointer-events-auto')).toBe(true);
        // A 44px hit area on touch, as the category link has.
        expect(link.className).toContain('pointer-coarse:before:-inset-y-');
    });

    test("on a feed's own page there is no byline but the menu is there", () => {
        renderList({ kind: 'feed', id: 'f-css' }, settled(page([item(1)])));

        const row = found(screen.getByRole('article').parentElement ?? undefined);

        expect(found(row.querySelector('[data-byline]') ?? undefined).childNodes.length).toBe(0);
        expect(within(row).getByRole('button', { name: 'Actions for Article 1' })).toBeTruthy();
    });

    // Tab through a row: title, feed link, then the menu (the category link sits between on All items).
    test('a row tabs title, feed, then the menu', () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

        const row = found(screen.getByRole('article').parentElement ?? undefined);

        expect(within(row).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/user/c/design/a/a1', '/user/f/f-css']);
        expect(within(row).getAllByRole('button').at(-1) === within(row).getByRole('button', { name: 'Actions for Article 1' })).toBe(true);
    });

    test('clicking the title records the list it came from', () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

        fireEvent.click(screen.getByRole('link', { name: 'Unread, Article 1' }));

        expect(readerNav?.getState().openedFrom).toEqual({ href: '/user/c/design', itemId: 'a1' });
    });

    // Back from the reader names the row it left: the list puts focus on its title, so the next Tab carries on from it.
    test('after Back, the row it left takes focus, only while focus is nowhere', async () => {
        const scope: ItemScope = { kind: 'category', id: 'design' };
        const { rerender } = renderList(scope, settled(page([item(1), item(2)])));
        const second = screen.getByRole('link', { name: 'Unread, Article 2' });

        act(() => readerNav?.getState().setReturnTo('a2'));
        rerender(list(scope, settled(page([item(1), item(2)]))));
        await waitFor(() => expect(document.activeElement === second).toBe(true));
        expect(readerNav?.getState().returnTo).toBeNull();

        // Focus already somewhere: the row doesn't take it.
        const first = screen.getByRole('link', { name: 'Unread, Article 1' });

        first.focus();
        act(() => readerNav?.getState().setReturnTo('a2'));
        rerender(list(scope, settled(page([item(1), item(2)]))));
        await waitFor(() => expect(readerNav?.getState().returnTo).toBeNull());
        expect(document.activeElement === first).toBe(true);
    });

    test('a Ctrl-click (a new tab) leaves this tab with no list to go back to', () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

        fireEvent.click(screen.getByRole('link', { name: 'Unread, Article 1' }), { ctrlKey: true });

        expect(readerNav?.getState().openedFrom).toBeNull();
    });

    test('on All items each row links to its category', () => {
        renderList(ALL, settled(page([item(1), item(2, 'f-misc')])));

        const [first, second] = screen.getAllByRole('article');

        expect(within(first as HTMLElement).getByText('CSS-Tricks')).toBeTruthy();
        expect(within(first as HTMLElement).getByRole('link', { name: 'Design' }).getAttribute('href')).toBe('/user/c/design');
        expect(within(second as HTMLElement).getByRole('link', { name: 'Uncategorized' }).getAttribute('href')).toBe('/user/c/uncategorized');
    });

    // A long name wraps in full, but its first words stay on the sticker's line, and the category follows after.
    test('the feed sticker and name are one group, with the name free to wrap and never cut off', () => {
        renderList(ALL, settled(page([item(1)])));

        const name = within(screen.getByRole('article')).getByText('CSS-Tricks');
        const group = found(name.parentElement ?? undefined);

        expect(group.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(['min-w-0', 'break-words'].every((cls) => name.classList.contains(cls))).toBe(true);
        expect(name.classList.contains('truncate')).toBe(false);
        expect(group.contains(within(screen.getByRole('article')).getByRole('link', { name: 'Design' }))).toBe(false);
    });

    test('the feed line sizes to its name, with no basis or width floor', () => {
        renderList(ALL, settled(page([item(1)])));

        const group = found(within(screen.getByRole('article')).getByText('CSS-Tricks').parentElement ?? undefined);

        expect(group.className).toStartWith('group/feed pointer-events-auto relative flex min-w-0 max-w-full items-start gap-2 rounded-tag');
    });

    // A block of inline text, so a wrapped name starts its second line flush left under the dot; only a word wider
    // than the line breaks inside itself.
    test('the category link is a block whose name wraps between words', () => {
        renderList(ALL, settled(page([item(1)])));

        const link = within(screen.getByRole('article')).getByRole('link', { name: 'Design' });
        const name = within(link).getByText('Design');

        expect(link.classList.contains('block')).toBe(true);
        expect([...link.classList].filter((cls) => ['flex', 'inline-flex', 'wrap-anywhere'].includes(cls))).toEqual([]);
        expect(name.tagName).toBe('SPAN');
        expect(name.classList.contains('[overflow-wrap:anywhere]')).toBe(true);
    });

    // Out of the text flow, the dot leaves no break after it, so a long single word can't leave it alone on a line.
    test('the category dot sits outside the text, which indents to clear it', () => {
        renderList(ALL, settled(page([item(1)])));

        const link = within(screen.getByRole('article')).getByRole('link', { name: 'Design' });

        expect(link.classList.contains('indent-4')).toBe(true);
        expect(found(link.querySelector('.field-dot') ?? undefined).classList.contains('absolute')).toBe(true);
    });

    test('the category link takes taps back from the pass-through byline', () => {
        renderList(ALL, settled(page([item(1)])));

        expect(within(screen.getByRole('article')).getByRole('link', { name: 'Design' }).classList.contains('pointer-events-auto')).toBe(true);
    });

    test('the byline stacks the feed line, then the health mark, then the category', () => {
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        renderList(ALL, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        const article = within(screen.getByRole('article'));
        const byline = found(screen.getByRole('article').querySelector('[data-byline]') ?? undefined);
        const lines = [article.getByText('CSS-Tricks').parentElement, article.getByText("Can't reach"), article.getByRole('link', { name: 'Design' })];

        expect([...byline.children]).toEqual(lines as Element[]);
    });

    test('a category page shows the feed but no category link', () => {
        renderList({ kind: 'category', id: 'design' }, settled(page([item(1)])));

        const article = screen.getByRole('article');

        expect(within(article).getByText('CSS-Tricks')).toBeTruthy();
        expect(within(article).queryByRole('link', { name: 'Design' })).toBeNull();
    });

    test('renaming a feed updates every row\'s byline', async () => {
        renderList(ALL, settled(page([item(1), item(2, 'f-misc'), item(3)])));

        act(() => client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [subscription('s-css', 'f-css', 'CSS-Tricks Weekly', 'design')] }));

        await waitFor(() => expect(screen.getAllByText('CSS-Tricks Weekly')).toHaveLength(2));
        expect(screen.queryByText('CSS-Tricks')).toBeNull();
    });

    test('a row whose time changes shows the new label after the tick', () => {
        jest.useFakeTimers();
        // Local noon, so 59 seconds back is still Today in any zone.
        setSystemTime(new Date(2026, 11, 4, 12, 0, 0));
        renderList(ALL, settled(page([{ ...item(1), sortAt: new Date(Date.now() - 59_000).toISOString() }])));

        const time = within(screen.getByRole('article')).getByText('Just now');

        act(() => void jest.advanceTimersByTime(60_000));

        expect(time.textContent).toBe('1 min ago');
    });

    test('when the cache already has the list, the server promise is never waited for', () => {
        client.setQueryData(itemsKey(ALL), { pages: [page(articles(1, 3))], pageParams: [null] });
        renderList(ALL, new Promise(() => {}));

        expect(screen.getAllByRole('article')).toHaveLength(3);
    });

    test('a list with no articles says why, by the list it is', () => {
        const { unmount } = render(list({ kind: 'feed', id: 'f-css' }, settled(page([])), 'CSS-Tricks'), { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'No articles yet' })).toBeTruthy();
        expect(screen.getByText(/No articles from CSS-Tricks yet/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Back to top/ })).toBeNull();
        unmount();

        render(list({ kind: 'category', id: 'empty' }, settled(page([])), 'Reading'), { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'No feeds in Reading yet' })).toBeTruthy();
    });

    test('All items waiting for posts speaks of "your feeds", not the list\'s name', () => {
        renderList(ALL, settled(page([])));

        expect(screen.getByRole('heading', { level: 2, name: 'No articles yet' })).toBeTruthy();
        expect(screen.getByText('No articles from your feeds yet. New feeds can take a few minutes; we check about every 15 minutes.')).toBeTruthy();
    });

    test("an empty feed links to the feed's own website", () => {
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, siteUrl: 'https://css-tricks.com' }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        render(list({ kind: 'feed', id: 'f-css' }, settled(page([])), 'CSS-Tricks'), { wrapper: Session });

        expect(screen.getByRole('link', { name: 'Open website (opens in new tab)' }).getAttribute('href')).toBe('https://css-tricks.com');
    });

    test('an empty broken feed says it will fill once fixed, with no timing promise or site link', () => {
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, siteUrl: 'https://css-tricks.com', health: 'error' as const }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        render(list({ kind: 'feed', id: 'f-css' }, settled(page([])), 'CSS-Tricks'), { wrapper: Session });

        expect(screen.getByText('Once this feed works again, its articles will show up here.')).toBeTruthy();
        expect(screen.queryByText(/15 minutes/)).toBeNull();
        expect(screen.queryByRole('link', { name: /Open website/ })).toBeNull();
    });

    test('a failed first page shows "Couldn\'t load your articles." and Try again reads it again, busy meanwhile', async () => {
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: 'Boom', retryable: false } } }, { held: true, body: page(articles(1, 3)) });
        renderList(ALL, settled(null));

        await screen.findByText("Couldn't load your articles.");
        expect(screen.getByText("That's a hiccup on our side. Try again in a moment.")).toBeTruthy();
        expect(screen.getByText('Tried').textContent).toMatch(/^Tried \d{1,2}:\d{2}/);

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        const busy = await screen.findByRole('button', { name: 'Trying again…' });

        expect(busy.getAttribute('aria-busy')).toBe('true');
        expect(busy.hasAttribute('disabled')).toBe(false);

        api.release();
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
        expect(api.requests).toHaveLength(2);
    });

    test('back online, a first page that never loaded is read again', async () => {
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: 'Boom', retryable: false } } }, { body: page(articles(1, 3)) });
        renderList(ALL, settled(null));

        await screen.findByText("Couldn't load your articles.");

        act(() => void window.dispatchEvent(new Event('online')));

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
        expect(api.requests).toHaveLength(2);
    });

    test('a category row of a failing feed says Can\'t reach, and once a retry brings it back the mark goes, from the cache', async () => {
        const failing = { ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const };
        const lists: SubscriptionListResponse = { subscriptions: [failing, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] };

        client.setQueryData(subscriptionsQuery.queryKey, lists);
        renderList({ kind: 'category', id: 'design' }, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        expect(within(screen.getByRole('article')).getByText("Can't reach")).toBeTruthy();

        act(() => client.setQueryData(subscriptionsQuery.queryKey, readerSubscriptionsReducer(lists, { type: 'retried', subscription: { ...failing, health: 'active' } })));

        await waitFor(() => expect(within(screen.getByRole('article')).queryByText("Can't reach")).toBeNull());
        expect(api.requests).toHaveLength(0);
    });

    test('an error feed with no last error still says Can\'t reach in the byline', () => {
        const failing = { ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const, lastError: null };

        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [failing, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] });
        renderList({ kind: 'category', id: 'design' }, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        expect(within(screen.getByRole('article')).getByText("Can't reach")).toBeTruthy();
    });

    test('the byline of an address-broken feed says Address broken, never Failing or Dead', () => {
        const broken = {
            ...SUBSCRIPTION_LIST.subscriptions[0]!,
            health: 'error' as const,
            lastError: { code: 'http_4xx' as const, message: 'm', upstreamStatus: 404, retryable: false },
        };

        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [broken, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] });
        renderList({ kind: 'category', id: 'design' }, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        const article = within(screen.getByRole('article'));

        expect(article.getByText('Address broken')).toBeTruthy();
        expect(article.queryByText(/Failing|Dead/)).toBeNull();
    });
});
