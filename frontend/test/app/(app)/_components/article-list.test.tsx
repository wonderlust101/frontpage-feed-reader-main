// ArticleList: the rows in server HTML once the reader's zone is known, else the skeleton; the folders of rows; Load more and auto-load, their announcement and
// focus; bylines, times and health from the cache and clock; the cached list first; a failed first page read again.

import '../../../helpers/popover';
import '../../../helpers/navigation';
import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import { UNCATEGORIZED, type ItemCountsResponse, type ItemListResponse, type ItemSummary, type PageLayout, type SubscriptionListResponse } from '@frontpage/shared';
import { type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, setSystemTime, spyOn, test, type Mock } from 'bun:test';
import { Activity, Suspense, useEffect, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ArticleList } from '../../../../src/app/(app)/_components/article-list';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { usePageLayout } from '../../../../src/app/(app)/_hooks/use-page-layout';
import { ReaderNavStoreProvider, useReaderNavStore } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { ServerDaysContext } from '../../../../src/app/(app)/_lib/server-clock';
import type { DayOptions } from '../../../../src/features/items/day-groups';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { itemCountsQuery, itemsKey, type ItemScope } from '../../../../src/features/items/items-query';
import { preferencesQuery } from '../../../../src/features/preferences/preferences-query';
import { readerSubscriptionsReducer } from '../../../../src/features/subscriptions/reader-subscriptions';
import { categoriesQuery } from '../../../../src/features/categories/categories-query';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { CATEGORY_LIST, found, subscription, SUBSCRIPTION_LIST, PREFERENCES, ReaderQueries } from '../../../helpers/reader';

import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';

withDom();

let readActions: ReadActionsStub = stubReadActions();

const ALL: ItemScope = { kind: 'all' };
const LEMON = 'var(--color-field-lemon)';
// Noon, so articles seconds old are of one day, just after midnight too.
const NOW = new Date().setHours(12, 0, 0, 0);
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
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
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
        shortId: `a${n}`,
        feed: { id: feedId, slug: feedId, iconUrl: null, health: 'active', language: null, ...FEEDS[feedId] },
        title: `Article ${n}`,
        url: `https://example.test/${n}`,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: sortAt,
        sortAt,
        firstSeenAt: sortAt,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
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
        <ReaderQueries client={client}>
            <FeedbackProvider>
                <ReadActionsContext value={readActions.actions}>
                    <ReaderNavStoreProvider>
                        <Probe />
                        <Suspense fallback={<p>Waiting for the server</p>}>{children}</Suspense>
                    </ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

function list(scope: ItemScope, firstPage: Promise<ItemListResponse | null>, name = 'Front Page', layout: PageLayout = 'list') {
    return <ArticleList scope={scope} layout={layout} name={name} color={LEMON} firstPage={firstPage} titleRef={{ current: null }} />;
}

// The list as ListPage draws it: in its page's layout, from the cache.
function LaidOutList({ firstPage }: { firstPage: Promise<ItemListResponse | null> }) {
    const { layout } = usePageLayout(ALL);

    return list(ALL, firstPage, 'Front Page', layout);
}

async function settle() {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));
}

function renderList(scope: ItemScope, firstPage: Promise<ItemListResponse | null>) {
    return render(list(scope, firstPage), { wrapper: Session });
}

describe('ArticleList', () => {
    test('renders the skeleton in server HTML while the reader’s zone is unknown', () => {
        const html = renderToString(<Session>{list(ALL, settled(page(articles(1, 30), 'c1')))}</Session>);

        expect(html).toContain('Loading articles');
        expect(html).not.toContain('Article 1');
    });

    describe('with the reader’s zone', () => {
        const BERLIN: DayOptions = { timeZone: 'Europe/Berlin', locale: 'en-GB', weekStart: 1 };
        const READ_AT = '2026-12-10T12:00:00Z';
        const LATE = { ...item(1), sortAt: '2026-12-10T11:30:00Z' };
        const LAST_NIGHT = { ...item(2), sortAt: '2026-12-09T20:15:00Z' };

        function served(days: DayOptions) {
            return (
                <ServerDaysContext value={days}>
                    <Session>{list(ALL, settled({ ...page([LATE, LAST_NIGHT]), asOf: READ_AT }))}</Session>
                </ServerDaysContext>
            );
        }

        test('the server draws the rows in their days, at the reader’s own times', () => {
            const host = document.createElement('div');

            host.innerHTML = renderToString(served(BERLIN));

            expect(host.querySelector('[data-skeleton]')).toBeNull();
            expect([...host.querySelectorAll('h2')].map((heading) => heading.firstChild?.textContent)).toEqual(['Today', 'Yesterday']);
            expect([...host.querySelectorAll('article time')].map((time) => time.textContent)).toEqual(['30 min ago', '21:15']);
        });

        test('the browser takes those rows over as they are, then its own clock counts', async () => {
            const host = document.createElement('div');
            const mismatches: unknown[] = [];

            // The page was five minutes on its way.
            setSystemTime(new Date('2026-12-10T12:05:00Z'));
            document.body.append(host);
            host.innerHTML = renderToString(served(BERLIN));

            const [row] = host.querySelectorAll('article');
            const root = await act(async () => hydrateRoot(host, served(BERLIN), { onRecoverableError: (error) => mismatches.push(error) }));

            expect(mismatches).toEqual([]);
            expect(host.querySelector('article')).toBe(row!);
            expect(host.querySelector('article time')?.textContent).toBe('35 min ago');

            await act(async () => root.unmount());
            host.remove();
        });
    });

    // Its byline line holds only the time a mid-width row shows there; All Items' has the feed's sticker bar too.
    test('a feed page\'s skeleton has no feed bar in its byline, as its rows have none', () => {
        const html = renderToString(<Session>{list({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page(articles(1, 30))), 'CSS-Tricks')}</Session>);

        expect(html).toContain('Loading articles');
        expect(html).not.toContain('size-[1.5em]');
        expect(renderToString(<Session>{list(ALL, settled(page(articles(1, 30))))}</Session>)).toContain('size-[1.5em]');
    });

    test('after mount, Load more appends 30, announces "30 more articles", then focuses the first new title', async () => {
        api.answer('GET', '/api/items', { body: page(articles(31, 30), 'c2') });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        const button = screen.getByRole('button', { name: 'Load 30 More' });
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
        expect(screen.getByRole('heading', { level: 2, name: /60 shown so far$/ })).toBeTruthy();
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

        const button = screen.getByRole('button', { name: 'Load 30 More' });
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
        const button = screen.getByRole('button', { name: 'Load 30 More' });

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

        fireEvent.click(screen.getByRole('button', { name: 'Load 30 More' }));

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(59));
        expect(screen.getAllByRole('link', { name: 'Unread, Article 30' })).toHaveLength(1);
        expect(screen.getByRole('heading', { level: 2, name: /59 articles$/ })).toBeTruthy();
        expect(screen.getByText('That’s Everything')).toBeTruthy();
    });

    test("filtered to unread, the end counts what's still unread, then says caught up", async () => {
        // The sidebar has 3 unread in Design; the list loaded 2 rows, one read here since.
        const design: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
        const { rerender } = render(
            <ArticleList layout="list" scope={design} unreadOnly name="Design" color={LEMON} firstPage={settled(page([item(1), { ...item(2), isRead: true }]))} titleRef={{ current: null }} />,
            { wrapper: Session },
        );

        await waitFor(() => expect(screen.getByText('That’s Everything')).toBeTruthy());
        expect(screen.getByText(/^3 unread/)).toBeTruthy();
        expect(screen.queryByText(/articles ·/)).toBeNull();

        act(() => client.setQueryData(['categories'], { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, unread: 0 })) }));
        rerender(<ArticleList layout="list" scope={design} unreadOnly name="Design" color={LEMON} firstPage={settled(null)} titleRef={{ current: null }} />);

        await waitFor(() => expect(screen.getByText(/^You’re all caught up/)).toBeTruthy());
    });

    test('a failed Load more keeps the rows, offers Try again and says it failed', async () => {
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: 'Boom', retryable: false } } });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        const button = screen.getByRole('button', { name: 'Load 30 More' });

        fireEvent.click(button);

        await waitFor(() => expect(button.textContent).toBe('Try Again'));
        expect(feedback?.getState().said.message).toBe('Couldn’t load more.');
        expect(screen.getAllByRole('article')).toHaveLength(30);

        // Rows that come another way later aren't that press's: nothing counts them, and the focus stays.
        button.focus();
        act(() => client.setQueryData(itemsKey(ALL), { pages: [page(articles(1, 30), 'c1'), page(articles(31, 30), 'c2')], pageParams: [null, 'c1'] }));
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(60));
        await settle();
        expect(feedback?.getState().said.message).toBe('Couldn’t load more.');
        expect(document.activeElement?.closest('article')).toBeNull();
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

    // A page the server can't give: one try, then the reader decides, so there's no request loop.
    test('a failed auto-load leaves Try again and asks no more on its own', async () => {
        setGlobal('IntersectionObserver', FakeIntersectionObserver);
        api.answer('GET', '/api/items', { status: 400, body: { error: { code: 'invalid_input', message: 'Bad', retryable: false } } });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));

        act(() => intersect());

        const button = await screen.findByRole('button', { name: 'Try Again' });

        act(() => intersect());
        await settle();

        expect(api.requests).toHaveLength(1);
        expect(button.textContent).toBe('Try Again');
        expect(feedback?.getState().said.message).toBe('Couldn’t load more.');
    });

    test('a next page that failed is read again once the connection is back', async () => {
        api.answer('GET', '/api/items', { status: 400, body: { error: { code: 'invalid_input', message: 'Bad', retryable: false } } }, { body: page(articles(31, 30), 'c2') });
        renderList(ALL, settled(page(articles(1, 30), 'c1')));
        fireEvent.click(screen.getByRole('button', { name: /^Load/ }));
        await screen.findByRole('button', { name: 'Try Again' });

        act(() => void window.dispatchEvent(new Event('online')));

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(60));
        expect(api.requests).toHaveLength(2);
    });

    test("the feed page's rows have no feed sticker or name", () => {
        renderList({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page(articles(1, 2))));

        for (const article of screen.getAllByRole('article')) {
            expect(article.textContent).not.toContain('CSS-Tricks');
            expect(article.querySelectorAll('[data-byline] > :not([data-lead])').length).toBe(0);

            // Only the read dot's mark, the byline's unspoken copy of the time, the title's height-holding copy and the ⋯ button's
            // icon are hidden; no sticker. Compared as text, not elements.
            const hidden = [...article.querySelectorAll('[aria-hidden="true"]')].filter((element) => !element.closest('time, .read-dot, [data-lead], button') && !element.closest('h3'));

            expect(hidden.map((element) => element.outerHTML)).toEqual([]);
        }
    });

    test("a date heading's count says its unread rows, and a read row's dot and title say it is read", () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1), { ...item(2), isRead: true }])));

        const folder = screen.getByRole('heading', { level: 2, name: /1 unread of 2 articles$/ });

        expect(headingCount(folder)).toBe('1 unread');
        expect(screen.getByRole('link', { name: 'Article 2' }).closest('h3')?.classList.contains('font-normal')).toBe(true);
        // The dot is a mark, not a control: shown while unread, an empty slot once read, and silent (the title says "Unread,").
        expect([...document.querySelectorAll('.read-dot')].filter((dot) => !dot.closest('[data-lead]')).map((dot) => [dot.getAttribute('aria-hidden'), dot.hasAttribute('data-read')])).toEqual([
            ['true', false],
            ['true', true],
        ]);
        expect(screen.queryAllByRole('button', { name: /^Unread/ })).toHaveLength(0);
    });

    test('with every row read, the count is gone and the folder says only its size', () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([{ ...item(1), isRead: true }])));

        const folder = screen.getByRole('heading', { level: 2, name: /1 article$/ });

        expect(headingCount(folder)).toBe('');
    });

    // AC-8: the count is live: marking the day's rows read (as the read state writes the cache) takes the count away in place.
    test('marking a day\'s rows read takes its count from 3 to gone', async () => {
        const design: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
        const first = page(articles(1, 3));

        renderList(design, settled(first));

        const pill = () => headingCount(screen.getByRole('heading', { level: 2 }));

        expect(pill()).toBe('3 unread');
        expect(screen.getByRole('heading', { level: 2, name: /3 unread of 3 articles$/ })).toBeTruthy();

        const read = first.items.map((entry) => ({ ...entry, isRead: true }));

        act(() => client.setQueryData(itemsKey(design), { pages: [{ ...first, items: read }], pageParams: [null] }));

        await waitFor(() => expect(pill()).toBe(''));
        expect(screen.getByRole('heading', { level: 2, name: (name) => name.endsWith('3 articles') && !name.includes('unread') })).toBeTruthy();
    });

    test('one h2 per day bucket, in order, with the count and stripe', () => {
        jest.useFakeTimers();
        // Local noon, so a day back is Yesterday in any zone.
        setSystemTime(new Date(2026, 11, 10, 12, 0, 0));

        const at = (n: number, y: number, m: number, d: number) => ({ ...item(n), sortAt: new Date(y, m, d, 12, 0, 0).toISOString() });

        renderList({ kind: 'all' }, settled(page([at(1, 2026, 11, 10), at(2, 2026, 11, 9), at(3, 2026, 9, 15)])));

        const headings = screen.getAllByRole('heading', { level: 2 });

        expect(headings.map((heading) => heading.querySelector('span')?.textContent)).toEqual(['Today', 'Yesterday', 'October']);
        expect(headings.map(headingCount)).toEqual(['1 unread', '1 unread', '1 unread']);
        expect(headings[0]!.style.borderBottomColor).toBe('var(--color-field-lemon)');
    });

    test('on a category page the stripe is the page colour', () => {
        render(<ArticleList layout="list" scope={{ kind: 'category', id: 'design', slug: 'design' }} name="Design" color="rebeccapurple" firstPage={settled(page([item(1)]))} titleRef={{ current: null }} />, { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2 }).style.borderBottomColor).toBe('rebeccapurple');
    });

    test("the row menu's read item is a verb with no state mark beside it", async () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1), { ...item(2), isRead: true }])));

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as Read' }).length).toBe(1));

        // The dot only ever shows state; a mark beside a verb read as its opposite.
        expect(screen.getByRole('menuitem', { name: 'Mark as Read' }).querySelector('.rounded-full') === null).toBe(true);
    });

    test('a copy the browser refuses says so on screen, not only to a screen reader', async () => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } });

        try {
            renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

            act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
            await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Copy Link' }).length).toBe(1));
            act(() => screen.getByRole('menuitem', { name: 'Copy Link' }).click());

            await waitFor(() => expect(feedback?.getState().queue.shown?.lead).toBe('Couldn’t copy the link'));
            expect(feedback?.getState().queue.shown?.tone).toBe('error');
        } finally {
            Reflect.deleteProperty(navigator, 'clipboard');
        }
    });

    test('a copied link shows Copied over ⋯ for two seconds and says so, with no toast', async () => {
        const copied: string[] = [];

        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (text: string) => Promise.resolve(void copied.push(text)) } });

        try {
            renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

            act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
            await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Copy Link' }).length).toBe(1));
            jest.useFakeTimers();
            act(() => screen.getByRole('menuitem', { name: 'Copy Link' }).click());
            await act(async () => {});

            expect(copied).toHaveLength(1);
            expect(feedback?.getState().said.message).toBe('Link copied');
            expect(feedback?.getState().queue.shown).toBeFalsy();
            // ⋯ keeps its name; the pill is only seen.
            expect(screen.getAllByRole('button', { name: 'Actions for Article 1' })).toHaveLength(1);
            expect(screen.getByText('Copied').closest('[aria-hidden="true"]') === null).toBe(false);

            act(() => void jest.advanceTimersByTime(2000));

            expect(screen.queryByText('Copied')).toBeNull();
        } finally {
            Reflect.deleteProperty(navigator, 'clipboard');
        }
    });

    test("the row menu's Mark as read marks it read", async () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as Read' }).length).toBe(1));
        act(() => screen.getByRole('menuitem', { name: 'Mark as Read' }).click());

        expect(readActions.marks).toEqual([{ ids: ['a1'], isRead: true }]);
        // Focus returns to "⋯", whose name doesn't change: the result is said instead.
        await waitFor(() => expect(feedback?.getState().said.message).toBe('Marked as read: Article 1'));
    });

    test('the title links to the reader in the same tab', () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

        const link = screen.getByRole('link', { name: 'Unread, Article 1' });

        expect(link.getAttribute('href')).toBe('/category/design/a1');
        expect(link.hasAttribute('target')).toBe(false);
        expect(screen.queryByText('(opens in new tab)')).toBeNull();
    });

    // Open original lives in the row's menu: no row has a stamp, and a row without a safe link has no Open original.
    test('rows have no Postmark; the menu opens the original only where there is a safe link', async () => {
        renderList(ALL, settled(page([item(1), { ...item(2), url: 'javascript:alert(1)' }, { ...item(3), url: null }])));

        const [, scripted, linkless] = screen.getAllByRole('listitem').filter((row) => row.querySelector('article'));

        expect(screen.queryAllByRole('link', { name: /Open Original/ }).length).toBe(0);
        expect(within(found(scripted)).getByText('No link to the original')).toBeTruthy();
        // Every row opens the reader, with or without a link to the original.
        expect(within(found(linkless)).getByRole('link', { name: 'Unread, Article 3' }).getAttribute('href')).toBe('/all/a3');

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: /^Open Original/ }).length).toBe(1));
        act(() => screen.getByRole('button', { name: 'Actions for Article 3' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as Read' }).length).toBe(1));
        expect(screen.queryAllByRole('menuitem', { name: /^Open Original/ }).length).toBe(0);
    });

    // The underline says it's a link: no arrow after the name.
    test("the byline's feed name links to its feed page, with no arrow", () => {
        renderList(ALL, settled(page([item(1)])));

        const link = within(screen.getByRole('article')).getByRole('link', { name: nameIgnoringSpaces('CSS-Tricks') });

        expect(link.getAttribute('href')).toBe('/feed/f-css');
        expect(link.querySelector('.lucide-arrow-right, [class*="arrow"]')).toBeNull();
    });

    test("on a feed's own page there is no byline but the menu is there", () => {
        renderList({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page([item(1)])));

        const row = found(screen.getByRole('article').parentElement ?? undefined);

        expect(row.querySelectorAll('[data-byline] > :not([data-lead])').length).toBe(0);
        expect(within(row).getByRole('button', { name: 'Actions for Article 1' })).toBeTruthy();
    });

    // Tab through a row: title, feed link, then the menu (the category link sits between on All Items).
    test('a row tabs title, feed, then the menu', () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

        const row = found(screen.getByRole('article').parentElement ?? undefined);

        expect(within(row).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/category/design/a1', '/feed/f-css']);
        expect(within(row).getAllByRole('button').at(-1) === within(row).getByRole('button', { name: 'Actions for Article 1' })).toBe(true);
    });

    // A List row's feed link is its own tab stop, so its menu has no Go to feed (a card's has: card-list-item.test.tsx).
    test('a List row\'s ⋯ has no Go to feed', async () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));
        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as Read' }).length).toBe(1));
        expect(screen.queryByRole('menuitem', { name: 'Go to Feed' })).toBeNull();
    });

    test('clicking the title records the list it came from', () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

        fireEvent.click(screen.getByRole('link', { name: 'Unread, Article 1' }));

        expect(readerNav?.getState().openedFrom).toEqual({ href: '/category/design', shortId: 'a1' });
    });

    // Back from the reader names the row it left: the list puts focus on its title, so the next Tab carries on from it.
    test('after Back, the row it left takes focus, only while focus is nowhere', async () => {
        const scope: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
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

    // A rotation can change the column count, which moves the opened card off screen or under the sticky headings (its
    // scroll margin); a card clear of both stays put. The scroll waits a frame, after the browser's own scroll restore.
    describe.each(['list', 'media', 'cards'] as const)('after Back in %s', (layout) => {
        const scope: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
        let scrolled: Mock<Element['scrollIntoView']> | undefined;

        afterEach(() => scrolled?.mockRestore());

        async function goBackTo(top: number, margin = '0px') {
            const rows = settled(page([item(1), item(2)]));
            const { rerender } = render(list(scope, rows, 'Design', layout), { wrapper: Session });
            const link = screen.getByRole('link', { name: 'Unread, Article 2' });
            const article = found(link.closest('article') ?? undefined);

            scrolled = spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
            article.style.scrollMarginTop = margin;
            spyOn(article, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 100, height: 100, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) });
            act(() => readerNav?.getState().setReturnTo('a2'));
            rerender(list(scope, rows, 'Design', layout));
            await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

            return { scrolled, article, focused: document.activeElement === link };
        }

        test('a card below the viewport takes focus and scrolls into view once', async () => {
            const { scrolled, article, focused } = await goBackTo(window.innerHeight + 500);

            expect(focused).toBe(true);
            expect(scrolled).toHaveBeenCalledTimes(1);
            expect(scrolled.mock.contexts[0] === article).toBe(true);
            expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });
        });

        test('a card under the sticky headings scrolls into view', async () => {
            const { scrolled, focused } = await goBackTo(50, '120px');

            expect(focused).toBe(true);
            expect(scrolled).toHaveBeenCalledTimes(1);
        });

        test('a card in view takes focus and does not scroll', async () => {
            const { scrolled, focused } = await goBackTo(200, '120px');

            expect(focused).toBe(true);
            expect(scrolled).not.toHaveBeenCalled();
        });
    });

    test('a Ctrl-click (a new tab) leaves this tab with no list to go back to', () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

        fireEvent.click(screen.getByRole('link', { name: 'Unread, Article 1' }), { ctrlKey: true });

        expect(readerNav?.getState().openedFrom).toBeNull();
    });

    test('on All Items each row links to its category', () => {
        renderList(ALL, settled(page([item(1), item(2, 'f-misc')])));

        const [first, second] = screen.getAllByRole('article');

        expect(within(first as HTMLElement).getByRole('link', { name: nameIgnoringSpaces('CSS-Tricks') })).toBeTruthy();
        expect(within(first as HTMLElement).getByRole('link', { name: nameIgnoringSpaces('Design') }).getAttribute('href')).toBe('/category/design');
        expect(within(second as HTMLElement).getByRole('link', { name: nameIgnoringSpaces('Uncategorized') }).getAttribute('href')).toBe('/category/uncategorized');
    });

    // How a long name wraps beside its sticker is a browser check (AC-6); here, the sticker leads the feed link, and the
    // category is a link of its own.
    test('the feed link starts with its sticker and holds no category', () => {
        renderList(ALL, settled(page([item(1)])));

        const article = within(screen.getByRole('article'));
        const feed = article.getByRole('link', { name: nameIgnoringSpaces('CSS-Tricks') });

        expect(feed.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(feed.contains(article.getByRole('link', { name: nameIgnoringSpaces('Design') }))).toBe(false);
    });

    test('the byline runs the feed link, then the health mark, then the category', () => {
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        renderList(ALL, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        const article = within(screen.getByRole('article'));
        const byline = found(screen.getByRole('article').querySelector('[data-byline]') ?? undefined);
        const lines = [article.getByRole('link', { name: nameIgnoringSpaces('CSS-Tricks') }), article.getByText('Can’t reach'), article.getByRole('link', { name: nameIgnoringSpaces('Design') })];

        expect([...byline.querySelectorAll(':scope > :not([data-lead])')].every((child, index) => child === lines[index])).toBe(true);
        expect(byline.querySelectorAll(':scope > :not([data-lead])')).toHaveLength(3);
    });

    test('a category page shows the feed but no category link', () => {
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([item(1)])));

        const article = screen.getByRole('article');

        expect(within(article).getByRole('link', { name: nameIgnoringSpaces('CSS-Tricks') })).toBeTruthy();
        expect(within(article).queryByRole('link', { name: nameIgnoringSpaces('Design') })).toBeNull();
    });

    test('renaming a feed updates every row\'s byline', async () => {
        renderList(ALL, settled(page([item(1), item(2, 'f-misc'), item(3)])));

        act(() => client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [subscription('s-css', 'f-css', 'CSS-Tricks Weekly', 'design')] }));

        await waitFor(() => expect(screen.getAllByRole('link', { name: nameIgnoringSpaces('CSS-Tricks Weekly') })).toHaveLength(2));
        expect(screen.queryByRole('link', { name: nameIgnoringSpaces('CSS-Tricks') })).toBeNull();
    });

    test('a row whose time changes shows the new label after the tick', () => {
        jest.useFakeTimers();
        // Local noon, so 59 seconds back is still Today in any zone.
        setSystemTime(new Date(2026, 11, 4, 12, 0, 0));
        renderList(ALL, settled(page([{ ...item(1), sortAt: new Date(Date.now() - 59_000).toISOString() }])));

        const time = found(screen.getByRole('article').querySelector('time') ?? undefined);

        expect(time.textContent).toBe('Just now');

        act(() => void jest.advanceTimersByTime(60_000));

        expect(time.textContent).toBe('1 min ago');
    });

    test('when the cache already has the list, the server promise is never waited for', () => {
        client.setQueryData(itemsKey(ALL), { pages: [page(articles(1, 3))], pageParams: [null] });
        renderList(ALL, new Promise(() => {}));

        expect(screen.getAllByRole('article')).toHaveLength(3);
    });

    // Not in the list's box, which some browsers would hang a phone's fixed button from in Cards.
    test('what goes on top of the list comes before it, and not on an empty one', async () => {
        const topped = (scope: ItemScope, first: ItemListResponse) => (
            <ArticleList scope={scope} layout="cards" name="Front Page" color={LEMON} firstPage={settled(first)} titleRef={{ current: null }} top={<p>On top</p>} />
        );
        const { unmount } = render(topped(ALL, page(articles(1, 2))), { wrapper: Session });

        expect(screen.getByText('On top').nextElementSibling?.className).toBe('article-list');
        unmount();

        render(topped({ kind: 'category', id: 'empty', slug: 'empty' }, page([])), { wrapper: Session });
        expect(screen.queryByText('On top')).toBeNull();
    });

    // Nothing on screen to move, so no button to press.
    test('an empty list reads itself again when articles are counted in it', async () => {
        api.answer('GET', '/api/items', { body: page([item(1)]) });
        renderList({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page([])));

        expect(await screen.findAllByRole('article')).toHaveLength(1);
        expect(api.requests).toHaveLength(1);
    });

    test('a list with no articles says why, by the list it is', () => {
        // The counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: page([]) });

        const { unmount } = render(list({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page([])), 'CSS-Tricks'), { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'No Articles Yet' })).toBeTruthy();
        expect(screen.getByText(/New feeds can take a few minutes/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Back to Top/ })).toBeNull();
        unmount();

        render(list({ kind: 'category', id: 'empty', slug: 'empty' }, settled(page([])), 'Reading'), { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'No Feeds in Reading Yet' })).toBeTruthy();
    });

    test('without any feeds the front page offers the moods, and Uncategorized only Add Feed', () => {
        // The counts here say otherwise, so each asks again.
        api.answer('GET', '/api/items', { body: page([]) }, { body: page([]) });
        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [] });

        const { unmount } = render(list(ALL, settled(page([]))), { wrapper: Session });

        expect(screen.getByRole('link', { name: 'Pick My Moods' })).toBeTruthy();
        unmount();

        render(list({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, settled(page([])), 'Uncategorized'), { wrapper: Session });

        expect(screen.getByRole('button', { name: 'Add Feed' })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Pick My Moods' })).toBeNull();
    });

    test('with the Unread filter on, a page with no feeds still says why, never "caught up"', () => {
        // The counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: page([]) }, { body: page([]) });

        const filtered = (scope: ItemScope, name: string) => (
            <ArticleList layout="list" scope={scope} unreadOnly name={name} color={LEMON} firstPage={settled(page([]))} titleRef={{ current: null }} onShowAll={() => {}} />
        );
        const { unmount } = render(filtered({ kind: 'category', id: 'empty', slug: 'empty' }, 'Reading'), { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'No Feeds in Reading Yet' })).toBeTruthy();
        unmount();

        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: SUBSCRIPTION_LIST.subscriptions.filter((entry) => entry.categoryId !== null) });
        render(filtered({ kind: 'category', id: UNCATEGORIZED, slug: UNCATEGORIZED }, 'Uncategorized'), { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'Everything’s Filed' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Show Read Articles' })).toBeNull();
    });

    test("a Try Again that works hands its focus to the page's title", async () => {
        window.history.replaceState(null, '', '/all');
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: '', retryable: false } } }, { body: page([item(1)]) });
        render(<main><h1 tabIndex={-1}>Front Page</h1>{list(ALL, settled(null))}</main>, { wrapper: Session });

        const button = await screen.findByRole('button', { name: 'Try Again' });

        button.focus();
        await act(async () => fireEvent.click(button));

        await waitFor(() => expect(document.activeElement === screen.getByRole('heading', { level: 1 })).toBe(true));
        expect(screen.getAllByRole('article')).toHaveLength(1);
    });

    describe('an Unread list with nothing on its first page', () => {
        const unreadOnly = (first: ItemListResponse) => (
            <main>
                <ArticleList layout="list" scope={ALL} unreadOnly name="Front Page" color={LEMON} firstPage={settled(first)} titleRef={{ current: null }} onShowAll={() => {}} />
            </main>
        );
        const reads = () => api.requests.filter((request) => request.path === '/api/items').length;

        test('looks on the later pages before it says everything is read', async () => {
            api.answer('GET', '/api/items', { body: page([], 'c2') }, { body: page([item(61)]) });
            render(unreadOnly(page([], 'c1')), { wrapper: Session });

            expect(screen.queryByText('You’ve Read Everything')).toBeNull();
            await waitFor(() => expect(screen.queryAllByRole('article')).toHaveLength(1));
            expect(reads()).toBe(2);
        });

        test('after a few empty pages it offers Load More rather than read on for good', async () => {
            api.answer('GET', '/api/items', ...Array.from({ length: 9 }, (_, index) => ({ body: page([], `c${index + 2}`) })));
            render(unreadOnly(page([], 'c1')), { wrapper: Session });

            await waitFor(() => expect(screen.queryByRole('button', { name: /^Load / }) !== null).toBe(true));
            await settle();
            expect(reads()).toBe(4);
            expect(screen.queryByText('You’ve Read Everything')).toBeNull();
        });

        test('articles counted since it was read are asked for, once', async () => {
            api.answer('GET', '/api/items', { body: page([]) }, { body: page([item(1)]) });
            render(unreadOnly(page([])), { wrapper: Session });

            await waitFor(() => expect(reads()).toBe(1));
            await settle();
            expect(reads()).toBe(1);

            act(() => client.setQueryData(['categories'], { ...CATEGORY_LIST, unreadTotal: CATEGORY_LIST.unreadTotal + 1 }));
            await waitFor(() => expect(screen.queryAllByRole('article')).toHaveLength(1));
        });
    });

    test('with the Unread filter on, a page with feeds and nothing unread is caught up', () => {
        // The counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: page([]) }, { body: page([]) });

        render(<ArticleList layout="list" scope={{ kind: 'category', id: 'design', slug: 'design' }} unreadOnly name="Design" color={LEMON} firstPage={settled(page([]))} titleRef={{ current: null }} onShowAll={() => {}} />, { wrapper: Session });

        expect(screen.getByRole('heading', { level: 2, name: 'Design Is All Read' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Show Read Articles' })).toBeTruthy();
    });

    test("an empty feed links to the feed's own website", () => {
        // The counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: page([]) });
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, siteUrl: 'https://css-tricks.com' }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        render(list({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page([])), 'CSS-Tricks'), { wrapper: Session });

        expect(screen.getByRole('link', { name: 'Open css-tricks.com (opens in new tab)' }).getAttribute('href')).toBe('https://css-tricks.com');
    });

    test('an empty broken feed says it will fill once fixed, with no timing promise or site link', () => {
        // The counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: page([]) });
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, siteUrl: 'https://css-tricks.com', health: 'error' as const }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        render(list({ kind: 'feed', id: 'f-css', slug: 'f-css' }, settled(page([])), 'CSS-Tricks'), { wrapper: Session });

        expect(screen.getByText('Once this feed works again, its articles will show up here.')).toBeTruthy();
        expect(screen.queryByText(/15 minutes/)).toBeNull();
        expect(screen.queryByRole('link', { name: /Open Website/ })).toBeNull();
    });

    test('a failed first page says your articles didn’t show up, and Try Again reads it again, busy meanwhile', async () => {
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: 'Boom', retryable: false } } }, { held: true, body: page(articles(1, 3)) });
        renderList(ALL, settled(null));

        await screen.findByRole('heading', { name: 'Your Articles Didn’t Show Up' });
        expect(screen.getByText('That’s a hiccup on our side. Try again and we’ll go find them.')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

        const busy = await screen.findByRole('button', { name: 'Trying…' });

        expect(busy.getAttribute('aria-busy')).toBe('true');
        expect(busy.hasAttribute('disabled')).toBe(false);

        api.release();
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
        expect(api.requests).toHaveLength(2);
    });

    test('with the sidebar’s lists gone too, one card counts what loaded and Try Again asks for all three', async () => {
        const failed = { status: 403, body: { error: { code: 'forbidden', message: 'No', retryable: false } } };

        client.removeQueries({ queryKey: categoriesQuery.queryKey });
        client.removeQueries({ queryKey: subscriptionsQuery.queryKey });
        api.answer('GET', '/api/items', failed, { held: true, body: page(articles(1, 3)) });
        api.answer('GET', '/api/categories', failed, { body: CATEGORY_LIST });
        // Read once more by the list, as it takes the card's place.
        api.answer('GET', '/api/subscriptions', failed, failed, failed);
        renderList(ALL, settled(null));

        await screen.findByRole('heading', { name: 'Frontpage Didn’t Show Up' });
        expect(screen.getByText('0 of 3 Loaded')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
        await screen.findByText('1 of 3 Loaded');
        expect(screen.getAllByRole('listitem').map((part) => part.textContent)).toEqual(['Articles Didn’t Load', 'Categories Loaded', 'Feeds Didn’t Load']);

        api.release();
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
    });

    test('back online, a first page that never loaded is read again', async () => {
        api.answer('GET', '/api/items', { status: 500, body: { error: { code: 'internal', message: 'Boom', retryable: false } } }, { body: page(articles(1, 3)) });
        renderList(ALL, settled(null));

        await screen.findByRole('heading', { name: 'Your Articles Didn’t Show Up' });

        act(() => void window.dispatchEvent(new Event('online')));

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
        expect(api.requests).toHaveLength(2);
    });

    test('a category row of a failing feed says Can\'t reach, and once a retry brings it back the mark goes, from the cache', async () => {
        const failing = { ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const };
        const lists: SubscriptionListResponse = { subscriptions: [failing, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] };

        client.setQueryData(subscriptionsQuery.queryKey, lists);
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        expect(within(screen.getByRole('article')).getByText('Can’t reach')).toBeTruthy();

        act(() => client.setQueryData(subscriptionsQuery.queryKey, readerSubscriptionsReducer(lists, { type: 'retried', subscription: { ...failing, health: 'active' } })));

        await waitFor(() => expect(within(screen.getByRole('article')).queryByText('Can’t reach')).toBeNull());
        expect(api.requests).toHaveLength(0);
    });

    test('an error feed with no last error still says Can\'t reach in the byline', () => {
        const failing = { ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const, lastError: null };

        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [failing, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] });
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        expect(within(screen.getByRole('article')).getByText('Can’t reach')).toBeTruthy();
    });

    test('the byline of an address-broken feed says Address broken, never Failing or Dead', () => {
        const broken = {
            ...SUBSCRIPTION_LIST.subscriptions[0]!,
            health: 'error' as const,
            lastError: { code: 'http_4xx' as const, message: 'm', upstreamStatus: 404, retryable: false },
        };

        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: [broken, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] });
        renderList({ kind: 'category', id: 'design', slug: 'design' }, settled(page([{ ...item(1), feed: { ...item(1).feed, health: 'error' } }])));

        const article = within(screen.getByRole('article'));

        expect(article.getByText('Address broken')).toBeTruthy();
        expect(article.queryByText(/Failing|Dead/)).toBeNull();
    });
});

describe('ArticleList in a layout', () => {
    let scrolled: Mock<typeof window.scrollBy> | undefined;
    let rects: Mock<Element['getBoundingClientRect']> | undefined;
    // happy-dom calls every img complete; a test that says otherwise has it put back here, whatever it failed on.
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete');

    afterEach(() => {
        scrolled?.mockRestore();
        rects?.mockRestore();
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });

        if (complete)
            Object.defineProperty(HTMLImageElement.prototype, 'complete', complete);
        else
            Reflect.deleteProperty(HTMLImageElement.prototype, 'complete');
    });

    function setAllItemsLayout(layout: PageLayout) {
        act(() => client.setQueryData(preferencesQuery.queryKey, { preferences: { layout, uncategorizedLayout: null, isLayoutPicked: true, seen: [] } }));
    }

    function drawnLayout() {
        return document.querySelector<HTMLElement>('[data-layout]')?.dataset.layout;
    }

    // The stuck date heading ends at 120px; rows from 60px down, 100px tall in List and 150px in Media (their pictures).
    // Scrolled down the page: at the very top a layout change has no row to keep in place.
    function placeRows() {
        Object.defineProperty(window, 'scrollY', { value: 400, configurable: true });
        rects = spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
            const index = [...document.querySelectorAll('article')].indexOf(this as HTMLElement);
            const height = this.querySelector('[data-state]') ? 150 : 100;
            const [top, tall] = this.tagName === 'H2' ? [64, 56] : index >= 0 ? [60 + index * height, height] : [0, 0];

            return { top, bottom: top + tall, height: tall, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) };
        });
    }

    test('a change to the page\'s layout draws the same rows as Media, with no request', async () => {
        render(<LaidOutList firstPage={settled(page(articles(1, 3)))} />, { wrapper: Session });

        expect(drawnLayout()).toBe('list');
        expect(document.querySelectorAll('article [data-state]')).toHaveLength(0);

        setAllItemsLayout('media');

        await waitFor(() => expect(drawnLayout()).toBe('media'));
        expect([...document.querySelectorAll('article h3 a')].map((link) => link.getAttribute('href'))).toEqual(['/all/a1', '/all/a2', '/all/a3']);
        // Each row has its picture's box (a pattern here: these articles have no picture).
        expect(document.querySelectorAll('article [data-state="none"]')).toHaveLength(3);
        expect(api.requests).toHaveLength(0);
    });

    test('after a layout change from this tab, the row that was at the top is where it was', async () => {
        scrolled = spyOn(window, 'scrollBy').mockImplementation(() => {});
        placeRows();
        render(<LaidOutList firstPage={settled(page(articles(1, 3)))} />, { wrapper: Session });

        // Article 1 is under the date heading; Article 2, at 160px, is the first row in full view.
        act(() => readerNav?.getState().captureLayoutAnchor());
        setAllItemsLayout('media');

        await waitFor(() => expect(drawnLayout()).toBe('media'));
        // Drawn as Media, Article 2 is at 210px: 50px further down.
        expect(scrolled.mock.calls).toEqual([[0, 50]]);
        expect(readerNav?.getState().layoutAnchor).toBeNull();
    });

    // Ctrl K and Ctrl/Cmd+Z change the layout with focus on a row, which is drawn again as the new layout's row.
    test('the row whose title had focus has it again after a layout change from this tab', async () => {
        scrolled = spyOn(window, 'scrollBy').mockImplementation(() => {});
        placeRows();
        render(<LaidOutList firstPage={settled(page(articles(1, 3)))} />, { wrapper: Session });

        act(() => document.querySelector<HTMLElement>('article h3 a[href="/all/a3"]')?.focus());
        act(() => readerNav?.getState().captureLayoutAnchor());
        setAllItemsLayout('media');

        await waitFor(() => expect(drawnLayout()).toBe('media'));
        expect(document.activeElement?.getAttribute('href')).toBe('/all/a3');
        // The Media row's own title, not the List row's that was taken away.
        expect(document.activeElement?.closest('article')?.querySelector('[data-state]')).not.toBeNull();
    });

    // The anchor and focus find items by `[data-layout] article` and `article h3 a`: a card is found the same way.
    test('a change to Cards keeps the top row in place and gives focus to the card of the title that had it', async () => {
        scrolled = spyOn(window, 'scrollBy').mockImplementation(() => {});
        placeRows();
        render(<LaidOutList firstPage={settled(page(articles(1, 3)))} />, { wrapper: Session });

        act(() => document.querySelector<HTMLElement>('article h3 a[href="/all/a3"]')?.focus());
        act(() => readerNav?.getState().captureLayoutAnchor());
        setAllItemsLayout('cards');

        await waitFor(() => expect(drawnLayout()).toBe('cards'));
        // Article 2, the first row in full view at 160px, is a 150px card at 210px: 50px further down.
        expect(scrolled.mock.calls).toEqual([[0, 50]]);
        expect(document.activeElement?.getAttribute('href')).toBe('/all/a3');
        expect(document.activeElement?.closest('article')?.getAttribute('data-variant')).toBe('picture');
    });

    test('focus moved elsewhere before the redraw (Undo\'s back to its control) stays there', async () => {
        scrolled = spyOn(window, 'scrollBy').mockImplementation(() => {});
        placeRows();
        render(
            <>
                <button type="button">Media</button>
                <LaidOutList firstPage={settled(page(articles(1, 3)))} />
            </>,
            { wrapper: Session },
        );

        act(() => document.querySelector<HTMLElement>('article h3 a[href="/all/a3"]')?.focus());
        act(() => readerNav?.getState().captureLayoutAnchor());
        act(() => screen.getByRole('button', { name: 'Media' }).focus());
        setAllItemsLayout('media');

        await waitFor(() => expect(drawnLayout()).toBe('media'));
        expect(document.activeElement?.textContent).toBe('Media');
    });

    test('a layout change nothing anchored (another tab\'s) scrolls nothing', async () => {
        scrolled = spyOn(window, 'scrollBy').mockImplementation(() => {});
        placeRows();
        render(<LaidOutList firstPage={settled(page(articles(1, 3)))} />, { wrapper: Session });

        setAllItemsLayout('media');

        await waitFor(() => expect(drawnLayout()).toBe('media'));
        expect(scrolled).not.toHaveBeenCalled();
    });

    test('the first Media row with a picture fetches it at once, ahead of the rest', () => {
        const pictured = (n: number) => ({ ...item(n), imageUrl: `https://api.test/images/${n}.webp` });

        // These are still on their way.
        Object.defineProperty(HTMLImageElement.prototype, 'complete', { get: () => false, configurable: true });
        render(list(ALL, settled(page([item(1), pictured(2), pictured(3)])), 'Front Page', 'media'), { wrapper: Session });

        const images = [...document.querySelectorAll('article img')].map((image) => [image.getAttribute('loading'), image.getAttribute('fetchpriority')]);

        expect(images).toEqual([['eager', 'high'], ['lazy', null]]);
    });

    test('in Media, the server HTML has Media\'s skeleton', () => {
        const html = renderToString(<Session>{list(ALL, settled(page(articles(1, 3))), 'Front Page', 'media')}</Session>);

        expect(html).toContain('Loading articles');
        expect(html).toContain('data-layout="media"');
    });
});

describe('ArticleList in Cards', () => {
    const CSS_FEED: ItemScope = { kind: 'feed', id: 'f-css', slug: 'f-css' };

    const pictured = (n: number) => ({ ...item(n), imageUrl: `https://api.test/images/${n}.webp` });

    function cards(scope: ItemScope, firstPage: ItemListResponse, name = 'Front Page') {
        return render(list(scope, settled(firstPage), name, 'cards'), { wrapper: Session });
    }

    function variants() {
        return [...document.querySelectorAll<HTMLElement>('[data-layout] article')].map((article) => article.dataset.variant);
    }

    // E1: the flag picks band cards on the text feed's own page only; elsewhere its articles are picture cards.
    test('a feed with few pictures has band cards on its own page, and picture cards on All Items', () => {
        const { unmount } = cards(CSS_FEED, { ...page([item(1), { ...item(2), imageUrl: 'https://api.test/images/2.webp' }]), hasPictures: false }, 'CSS-Tricks');

        expect(variants()).toEqual(['band', 'band']);
        // A band is the pattern, even for an article that has a picture.
        expect([...document.querySelectorAll('article [data-state]')].map((box) => box.getAttribute('data-state'))).toEqual(['none', 'none']);
        unmount();

        cards(ALL, page([pictured(2)]));

        expect(variants()).toEqual(['picture']);
    });

    test('a feed with pictures has picture cards on its own page', () => {
        cards(CSS_FEED, { ...page([pictured(1)]), hasPictures: true }, 'CSS-Tricks');

        expect(variants()).toEqual(['picture']);
    });

    // Beside picture cards it keeps the 3:2 box (its pattern), so the row's titles line up; bands are a text feed's.
    test('on All Items an article with no picture is a picture card, its box drawn as its pattern', () => {
        cards(ALL, page([item(1), pictured(2)]));

        expect(variants()).toEqual(['picture', 'picture']);
        expect(document.querySelector('article [data-state]')?.getAttribute('data-state')).toBe('none');
    });

    // The page already knows its feed is a text feed, so the cards of another filter load in as bands, not picture ghosts.
    test('Unread only on a text feed\'s page loads in band ghost cards, then band cards', async () => {
        const first = { ...page([item(1), { ...item(2), isRead: true }]), hasPictures: false };
        const { rerender } = cards(CSS_FEED, first, 'CSS-Tricks');

        api.answer('GET', '/api/items', { held: true, body: { ...page([item(1)]), hasPictures: true } });
        rerender(<ArticleList scope={CSS_FEED} layout="cards" unreadOnly name="CSS-Tricks" color={LEMON} firstPage={settled(null)} titleRef={{ current: null }} />);

        const ghosts = [...document.querySelectorAll<HTMLElement>('[role="status"][data-layout="cards"] [data-variant]')];

        expect(ghosts.map((ghost) => ghost.dataset.variant)).toEqual(['band', 'band', 'band']);

        api.release();
        await waitFor(() => expect(variants()).toHaveLength(1));
        expect(variants()).toEqual(['band']);
    });

    // H22: the flag is read once, at page load: a refetch that flips it never restyles the page.
    test('a refetched first page with the flag flipped keeps the cards as they were', async () => {
        const first = { ...page([item(1)]), hasPictures: false };

        cards(CSS_FEED, first, 'CSS-Tricks');
        expect(variants()).toEqual(['band']);

        act(() => client.setQueryData(itemsKey(CSS_FEED), { pages: [{ ...first, items: [item(1), item(2)], hasPictures: true }], pageParams: [null] }));

        await waitFor(() => expect(variants()).toHaveLength(2));
        expect(variants()).toEqual(['band', 'band']);
    });

    // H31: an empty page is its empty state, with no list of cards.
    test('an empty list in Cards says why and draws no list', () => {
        // The counts here say otherwise, so it asks again.
        api.answer('GET', '/api/items', { body: page([]) });
        cards(CSS_FEED, page([]), 'CSS-Tricks');

        expect(screen.getByRole('heading', { level: 2, name: 'No Articles Yet' })).toBeTruthy();
        expect(document.querySelector('[data-layout]')).toBeNull();
        expect(screen.queryByRole('list')).toBeNull();
    });

    test('in Cards, the server HTML has Cards\' skeleton', () => {
        const html = renderToString(<Session>{list(ALL, settled(page(articles(1, 3))), 'Front Page', 'cards')}</Session>);

        expect(html).toContain('Loading articles');
        expect(html).toContain('data-layout="cards"');
        // Picture ghost cards: List's ghost rows are no cards.
        expect(html.match(/data-variant="picture"/g)).toHaveLength(3);
    });
});

// A date heading's bold count, without the " · " that follows the date ("" at 0, where it is gone).
function headingCount(heading: HTMLElement): string {
    return heading.querySelector('[aria-hidden="true"]')?.textContent?.replace(/^ · /, '') ?? '';
}
