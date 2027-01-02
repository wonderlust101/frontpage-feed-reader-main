// ReaderPage: the article from the server's read or the cache, its window, the title-first loading screen, the
// not-found state (from the server or the browser), focus after Next, and Back.

import '../../../helpers/popover';
import { backs, navigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemCountsResponse, ItemDetail, ItemListResponse, ItemNeighbour, ItemResponse, ItemSummary } from '@frontpage/shared';
import { type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { Activity, Suspense, useEffect, useState, type ReactNode } from 'react';
import { ReaderLoading } from '../../../../src/app/(app)/_components/reader-loading';
import { ReaderPage } from '../../../../src/app/(app)/_components/reader-page';
import { AccountOffer } from '../../../../src/features/auth/components/account-offer';
import { ReadingSettingsLink } from '../../../../src/app/(app)/_components/reading-settings-link';
import { useCanonicalAddress } from '../../../../src/app/(app)/_hooks/use-canonical-address';
import { LibrarySourceContext, type LibrarySource } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import { categoriesQuery } from '../../../../src/features/categories/categories-query';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider, useReaderNavStore, type OpenedFrom } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { itemCountsQuery, itemQuery, itemsKey, type ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { ITEMS_KEY } from '../../../../src/lib/query/keys';
import { reloadList } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { setMedia } from '../../../helpers/media';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, resetIntersections } from '../../../helpers/intersection-observer';
import { CATEGORY_LIST, SUBSCRIPTION_LIST, PREFERENCES, ReaderQueries } from '../../../helpers/reader';

import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';

withDom();

let readActions: ReadActionsStub = stubReadActions();

const DESIGN: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
const NOW = Date.now();
const COUNTS: ItemCountsResponse = { total: { items: 60, unread: 4 }, categories: [{ categoryId: 'design', items: 23, unread: 3 }], feeds: [] };
const FEED = { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active' as const, language: null };

let api: ApiStub;
let client: QueryClient;
let readerNav: ReturnType<typeof useReaderNavStore> | undefined;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;
// Where the reader came from as the session starts, as a row's click would have left it.
let startOpenedFrom: OpenedFrom | null = null;

beforeEach(() => {
    readActions = stubReadActions();
    api = stubApi();
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
    client.setQueryData(itemCountsQuery.queryKey, COUNTS);
    startOpenedFrom = null;
    backs.count = 0;
});

afterEach(() => {
    api.restore();
    client.clear();
});

function detail(id: string, title: string): ItemDetail {
    const sortAt = new Date(NOW - 60_000).toISOString();

    return {
        id,
        shortId: id,
        feed: FEED,
        title,
        url: `https://example.test/${id}`,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: sortAt,
        sortAt,
        firstSeenAt: sortAt,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
        contentHtml: `<p>Body of ${title}</p>`,
        updatedAt: null,
        readingMinutes: 3,
    };
}

function neighbour(id: string, title: string): ItemNeighbour {
    return { id, shortId: id, title, sortAt: new Date(NOW).toISOString(), isRead: false, feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null } };
}

const A = { item: detail('a', 'Article A'), newer: neighbour('z', 'Article Z'), older: neighbour('b', 'Article B') } satisfies ItemResponse;
const B = { item: detail('b', 'Article B'), newer: neighbour('a', 'Article A'), older: neighbour('c', 'Article C') } satisfies ItemResponse;
const C = { item: detail('c', 'Article C'), newer: neighbour('b', 'Article B'), older: null } satisfies ItemResponse;

// A promise that has already answered, as React reads it without suspending (the server's read, streamed in).
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

function Probe() {
    const nav = useReaderNavStore();
    const store = useFeedbackStore();

    useState(() => nav.getState().setOpenedFrom(startOpenedFrom));
    useEffect(() => {
        readerNav = nav;
        feedback = store;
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
                        {children}
                    </ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

// One article's route, as the reader's routes draw it: a new boundary per article, as each article is its own page.
function reader(shortId: string, response: Promise<ItemResponse | null | undefined>, scope: ItemScope = DESIGN) {
    return (
        <Suspense key={shortId} fallback={<ReaderLoading scope={scope} shortId={shortId} />}>
            <ReaderPage scope={scope} shortId={shortId} response={response} settingsLink={<ReadingSettingsLink />} />
        </Suspense>
    );
}

// Rendered in an awaited act, so React can retry what suspended once its promise answers.
async function show(element: ReactNode) {
    let rerender: ((next: ReactNode) => void) | undefined;

    await act(async () => {
        ({ rerender } = render(element, { wrapper: Session }));
    });

    return { rerender: rerender as (next: ReactNode) => void };
}

// The page's own control: the overlay bars hold copies, inert (out of reach) while hidden.
function findLive(role: string, name: string) {
    return waitFor(() => {
        const live = screen.getAllByRole(role, { name }).find((element) => !element.closest('[inert]'));

        if (!live)
            throw new Error(`no live ${role} named ${name}`);

        return live;
    });
}

function heading() {
    return screen.getByRole('heading', { level: 1 });
}

function summary(id: string, title: string): ItemSummary {
    return detail(id, title);
}

describe('ReaderPage', () => {
    test('a reader\'s article has no account offer', async () => {
        await show(reader('a', settled(A)));

        expect(await screen.findByRole('heading', { level: 1, name: 'Article A' })).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'With an Account' })).toBeNull();
    });

    // The next article is read ahead while this one shows, with this one as it was then.
    test('an article marked since the server read the page keeps its mark, here and beside its neighbours', async () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, { ...A, item: { ...A.item, isRead: false } });
        client.setQueryData(itemsKey(DESIGN), { pages: [{ items: [{ ...summary('b', 'Article B'), isRead: false }, { ...summary('c', 'Article C'), isRead: true }], nextCursor: null, asOf: new Date(NOW).toISOString(), hasPictures: null }], pageParams: [null] });
        await show(reader('b', settled({ item: { ...B.item, isRead: true }, newer: { ...B.newer, isRead: true }, older: B.older })));

        const { newer, older } = client.getQueryData<ItemResponse>(itemQuery(DESIGN, 'b').queryKey)!;

        expect([newer?.isRead, older?.isRead]).toEqual([false, true]);
        // Unread as the reader last left it, so showing it reads it.
        expect(readActions.marks).toEqual([{ ids: ['b'], isRead: true }]);
    });

    // As the guest's route passes it: after "Next in …", in the reading column, but no part of the article itself.
    test('the account offer follows "Next in …", outside the <article>', async () => {
        await show(
            <ReaderPage scope={DESIGN} shortId="a" response={settled(A)} afterEnd={<AccountOffer />} />,
        );

        const offer = await screen.findByRole('region', { name: 'With an Account' });
        const next = screen.getByRole('region', { name: 'Next in Design' });

        expect(next.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(offer.closest('article')).toBeNull();
        expect(offer.closest('.reader-text') !== null).toBeTrue();
    });

    test("first load renders the API's article, title in an h1", async () => {
        render(reader('a', settled(A)), { wrapper: Session });

        expect((await screen.findByRole('heading', { level: 1, name: 'Article A' })).getAttribute('tabindex')).toBe('-1');
        expect(screen.getByText('Body of Article A')).toBeTruthy();
        expect(screen.getAllByRole('region', { name: /^In Design/ })).toHaveLength(1);
        expect(screen.getAllByRole('region', { name: 'Next in Design' })).toHaveLength(1);
        // One trail landmark: the docked bar's copy is part of its own nav.
        expect(screen.getAllByRole('navigation', { name: 'Breadcrumb' })).toHaveLength(1);
        expect((await findLive('navigation', 'Breadcrumb')).textContent).toContain('Design');
    });

    test('the title and the text say the language of the feed', async () => {
        await show(reader('a', settled({ ...A, item: { ...A.item, feed: { ...FEED, language: 'fr' } } })));

        expect(heading().querySelector('[lang]')?.getAttribute('lang')).toBe('fr');
        expect(screen.getByText('Body of Article A').closest('[lang]')?.getAttribute('lang')).toBe('fr');
    });

    // Everything the article does is in the byline's "⋯": no stamp, and no toggle of its own at the end.
    test('the More menu keeps the article unread and opens the original; there is no Postmark', async () => {
        render(reader('a', settled({ ...A, item: { ...A.item, isRead: true } })), { wrapper: Session });

        const trigger = await screen.findByRole('button', { name: 'More actions for Article A' });

        expect(screen.queryAllByRole('link', { name: /Open Original/ }).length).toBe(0);
        expect(screen.queryAllByRole('button', { name: 'Mark as Unread' }).length).toBe(0);
        act(() => trigger.click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as Unread' }).length).toBe(1));
        expect(screen.queryAllByRole('menuitem', { name: /^Open Original/ }).length).toBe(1);
        await act(async () => screen.getByRole('menuitem', { name: 'Mark as Unread' }).click());
        expect(readActions.marks.at(-1)).toEqual({ ids: ['a'], isRead: false });
        // No toast: the same item flips it back.
        await waitFor(() => expect(feedback?.getState().said.message).toBe('Kept unread'));
        expect(feedback?.getState().queue.shown).toBeNull();
    });

    test('Mark as Read is said too', async () => {
        await show(reader('a', settled({ ...A, item: { ...A.item, isRead: false } })));
        await waitFor(() => expect(readActions.marks).toHaveLength(1));
        expect(feedback?.getState().said.message).toBe('');

        act(() => screen.getByRole('button', { name: 'More actions for Article A' }).click());
        await act(async () => screen.getByRole('menuitem', { name: 'Mark as Read' }).click());

        await waitFor(() => expect(feedback?.getState().said.message).toBe('Marked as read'));
    });

    // One article bar at a time (FR-17): at the top the Back row holds Aa and ⋯, the bars only placeholders, and the
    // byline no longer carries ⋯.
    test('only one place renders Aa and More, the Back row at the top, and the byline has neither', async () => {
        render(reader('a', settled(A)), { wrapper: Session });

        const more = await screen.findByRole('button', { name: 'More actions for Article A' });
        const aa = screen.getByRole('button', { name: 'Aa Text 100%' });

        // Every other copy is a placeholder: no popover, out of the keyboard's and the screen reader's reach.
        expect(document.querySelectorAll('.reader-aa[popovertarget]')).toHaveLength(1);
        expect(screen.getAllByRole('button', { name: /^Aa Text/ })).toHaveLength(1);
        expect(aa.closest('nav')).toBeNull();
        expect(more.closest('nav')).toBeNull();
        expect(document.querySelectorAll('.reader-dock [aria-hidden="true"][inert] .reader-aa, .reader-phone [aria-hidden="true"][inert] .reader-aa')).toHaveLength(2);
        expect(screen.getByRole('link', { name: 'All Reading Settings' }).getAttribute('href')).toBe('/settings/reading');
    });

    // The DOM reads as the row shows: on a phone Aa and ⋯ end Back's line and the trail wraps under them; from sm the
    // trail comes first and they end the row.
    test("Aa and More sit in the Back row's DOM where they show", async () => {
        for (const [isWide, order] of [[false, ['Back', 'Aa', 'More', 'trail']], [true, ['Back', 'trail', 'Aa', 'More']]] as const) {
            setMedia('(width >= 40rem)', isWide);

            const { unmount } = render(reader('a', settled(A)), { wrapper: Session });
            const more = await screen.findByRole('button', { name: 'More actions for Article A' });
            const marks = new Map([
                ['Back', screen.getAllByRole('link', { name: 'Back' }).find((link) => !link.closest('nav'))!],
                ['Aa', screen.getByRole('button', { name: /^Aa Text/ })],
                ['More', more],
                ['trail', screen.getByRole('navigation', { name: /trail|breadcrumb/i })],
            ]);
            const isBefore = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
            const sorted = [...marks.entries()].sort(([, a], [, b]) => (isBefore(a, b) ? -1 : 1)).map(([name]) => name);

            expect(sorted).toEqual([...order]);
            unmount();
        }

        setMedia('(width >= 40rem)', false);
    });

    test('an article with nothing to read shows where it is instead of a body, and no "only sends the start"', async () => {
        const linkOnly = { ...detail('a', 'Article A'), url: 'https://www.cockroachlabs.com/blog/v26', isLinkOnly: true, hasFullContent: false, contentHtml: '<a href="https://news.ycombinator.com/item?id=1">Comments</a>' };

        render(reader('a', settled({ ...A, item: linkOnly })), { wrapper: Session });

        expect((await screen.findByRole('heading', { level: 2, name: 'This Article Is on cockroachlabs.com' })).textContent).toBeTruthy();
        expect(screen.getAllByRole('link', { name: 'Read It There (opens in new tab)' }).length).toBe(1);
        expect(screen.queryByText('Comments')).toBeNull();
        expect(screen.queryByText(/only sends the start/)).toBeNull();
        expect(screen.getAllByRole('region', { name: 'Next in Design' })).toHaveLength(1);
    });

    test('names a reading time only where the whole article is here', async () => {
        const { unmount } = render(reader('a', settled(A)), { wrapper: Session });

        expect(await screen.findByText(/3 min read/)).toBeTruthy();
        unmount();

        render(reader('b', settled({ ...B, item: { ...B.item, hasFullContent: false } })), { wrapper: Session });

        expect(await screen.findByText(/only sends the start/)).toBeTruthy();
        expect(screen.queryByText(/min read|Reading time/)).toBeNull();
    });

    test('opening an article marks it read, with no toast', async () => {
        await show(reader('a', settled(A)));
        await waitFor(() => expect(readActions.marks).toEqual([{ ids: ['a'], isRead: true }]));
        expect(feedback?.getState().queue.shown).toBeNull();
    });

    // Next keeps a page left and shows it again: Mark as Unread has to hold then.
    test('it is marked once: coming back to the page leaves it as the reader left it', async () => {
        const { rerender } = await show(<Activity mode="visible">{reader('a', settled(A))}</Activity>);

        await waitFor(() => expect(readActions.marks).toHaveLength(1));
        await act(async () => rerender(<Activity mode="hidden">{reader('a', settled(A))}</Activity>));
        await act(async () => rerender(<Activity mode="visible">{reader('a', settled(A))}</Activity>));

        expect(heading().textContent).toBe('Article A');
        expect(readActions.marks).toHaveLength(1);
    });

    test('left by the browser’s own Back, its list still gets the row back', async () => {
        startOpenedFrom = { href: '/category/design', shortId: 'a' };

        const { rerender } = await show(reader('a', settled(A)));

        expect(readerNav?.getState().returnTo).toBeNull();
        await act(async () => rerender(null));
        expect(readerNav?.getState().returnTo).toBe('a');
    });

    test('arriving from a gone list (?moved=feed) says why in a toast', async () => {
        window.history.replaceState(null, '', '/feed/f-css/a?moved=feed');

        await show(reader('a', settled(A)));

        expect(feedback?.getState().queue.shown).toMatchObject({ lead: 'Feed renamed', message: 'The article opened in its feed.' });
        window.history.replaceState(null, '', '/');
    });

    test('a 404 renders the not-found state with Go to Design and the three newest articles', async () => {
        const page: ItemListResponse = { items: [summary('n1', 'Newest one'), summary('n2', 'Newest two'), summary('n3', 'Newest three'), summary('n4', 'Newest four')], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };

        api.answer('GET', '/api/items', { body: page });
        render(reader('gone', settled(null)), { wrapper: Session });

        expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('This Article Isn’t Here');
        expect(screen.getByRole('link', { name: 'Go to Design' }).getAttribute('href')).toBe('/category/design');
        expect(await screen.findByText('Newest in Design')).toBeTruthy();
        expect(screen.getByRole('link', { name: /Newest one/ }).getAttribute('href')).toBe('/category/design/n1');
        expect(screen.getByRole('link', { name: /Newest two/ })).toBeTruthy();
        expect(screen.getByText('Newest three')).toBeTruthy();
        expect(screen.queryByText('Newest four')).toBeNull();
    });

    test('the not-found state never lists the missing article itself', async () => {
        const page: ItemListResponse = { items: [summary('gone', 'The missing one'), summary('n2', 'Newest two'), summary('n3', 'Newest three')], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };

        api.answer('GET', '/api/items', { body: page });
        render(reader('gone', settled(null)), { wrapper: Session });

        expect(await screen.findByText('Newest in Design')).toBeTruthy();
        expect(screen.queryByText('The missing one')).toBeNull();
        expect(screen.getByText('Newest two')).toBeTruthy();
        expect(screen.getByText('Newest three')).toBeTruthy();
    });

    test('an article outside the list shows no window', async () => {
        render(reader('a', settled({ ...A, newer: null, older: null })), { wrapper: Session });

        await screen.findByRole('heading', { level: 1, name: 'Article A' });
        expect(screen.queryByRole('region', { name: /In Design/ })).toBeNull();
    });

    test("the margin window's neighbours step back while the end window is on screen", async () => {
        setGlobal('IntersectionObserver', FakeIntersectionObserver);

        try {
            await show(reader('a', settled(A)));
            await screen.findByRole('heading', { level: 1, name: 'Article A' });

            // The observer watching the end window's own container, not the docked bar's title observer.
            const endWindow = screen.getByRole('region', { name: 'Next in Design' }).parentElement!;
            const observer = FakeIntersectionObserver.made.find((entry) => entry.isConnected && entry.targets.includes(endWindow))!;
            const marginRows = () => [...document.querySelectorAll('aside li')].filter((row) => row.getAttribute('aria-current') !== 'true');
            const drive = (isIntersecting: boolean) => {
                const entry = { isIntersecting, target: endWindow } as unknown as IntersectionObserverEntry;

                act(() => observer.callback([entry], observer as unknown as IntersectionObserver));
            };

            expect(observer).toBeDefined();
            expect(marginRows()).toHaveLength(2);
            expect(marginRows().every((row) => !row.className.includes('[&_h3]:text-muted'))).toBe(true);

            // On load (a short article) the end window can be on screen already: nothing steps back before a scroll.
            drive(true);
            expect(marginRows().every((row) => !row.className.includes('[&_h3]:text-muted'))).toBe(true);

            act(() => {
                window.dispatchEvent(new Event('scroll'));
            });
            expect(marginRows().every((row) => row.className.includes('[&_h3]:text-muted'))).toBe(true);
            // By tone only: weight says read or unread, so a faded unread neighbour still reads unread.
            expect(marginRows().some((row) => row.className.includes('font-normal'))).toBe(false);

            drive(false);
            expect(marginRows().every((row) => !row.className.includes('[&_h3]:text-muted'))).toBe(true);
        } finally {
            resetIntersections();
            restoreGlobals();
        }
    });

    // From 55em the margin shows the facts, but it comes after the whole article in the page: a screen reader hears them
    // from the byline's line (kept, visually hidden), and the margin's copy is hidden from it so they're heard once.
    test('a screen reader hears the facts under the byline at every width, once, and the margin is named', async () => {
        await show(reader('a', settled(A)));
        await screen.findByRole('heading', { level: 1, name: 'Article A' });

        const aside = screen.getByRole('complementary', { name: 'About this article' });
        const line = document.querySelector('article p.text-meta')!.parentElement!;

        expect(line.className).toContain('@min-[55em]:sr-only');
        expect(line.className).not.toContain('@min-[55em]:hidden');
        expect(aside.querySelector('dl')!.closest('[aria-hidden="true"]')).not.toBeNull();
    });

    // The docked bar is 52px tall: its Back row never wraps, or a long feed name clipped Back and squeezed the title away.
    test("the docked bar's trail stays on one line", async () => {
        await show(reader('a', settled(A)));

        const bar = screen.getByRole('navigation', { name: 'Article bar', hidden: true });
        const row = bar.querySelector('ol')!.closest('div.-ml-3')!;

        expect(row.className).toContain('flex-nowrap');
        expect(row.className).not.toContain('flex-wrap ');
        expect(row.querySelector(':scope > div')!.className).toContain('[&_ol]:flex-nowrap');
    });

    // While the category's colour is unknown the byline keeps the soft placeholder fill; the firm ink rule means
    // "uncategorized" or "No color" and must not flash before a real colour arrives.
    test("the byline rule is a soft placeholder until the category's colour is known", () => {
        const { container } = render(<ReaderLoading scope={DESIGN} shortId="unknown" />, { wrapper: Session });
        const rule = container.querySelector('article')!.parentElement!.querySelector('.h-\\[3px\\]') as HTMLElement;

        expect(rule.style.background).toBe('var(--color-skeleton)');
        expect(rule.className).not.toContain('border-rule');
    });

    test('an uncategorized article gets the No color ink rule', async () => {
        const uncategorized = { ...A, item: { ...A.item, feed: { ...FEED, categoryId: null } } } satisfies ItemResponse;

        await show(reader('a', settled(uncategorized)));
        await screen.findByRole('heading', { level: 1, name: 'Article A' });

        const rule = document.querySelector('main article, article')!.querySelector('.h-\\[3px\\]') as HTMLElement;

        expect(rule.className).toContain('border-rule');
    });

    test('a cached article renders without waiting', () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, A);
        render(reader('a', new Promise(() => {})), { wrapper: Session });

        expect(heading().textContent).toBe('Article A');
    });

    test('loading a neighbour shows its real title before the body arrives', async () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, A);

        const held = Promise.withResolvers<ItemResponse | null>();

        await show(reader('b', held.promise));

        expect(heading().textContent).toBe('Article B');
        expect(heading().hasAttribute('tabindex')).toBe(false);
        expect(screen.getByText('CSS-Tricks')).toBeTruthy();
        expect(screen.queryByText('Body of Article B')).toBeNull();

        await act(async () => held.resolve(B));

        expect(await screen.findByText('Body of Article B')).toBeTruthy();
    });

    test('the loading byline keeps the Postmark slot and the facts line, as the loaded one has them', async () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, A);
        await show(reader('b', new Promise(() => {})));

        const row = screen.getByText('CSS-Tricks').closest('div') as HTMLElement;

        expect(row.className).toContain('min-h-[42px]');
        expect(row.parentElement!.querySelector('.ghost-bar')).toBeTruthy();
    });

    test('with nothing cached, the ghost title is a block a line tall and the byline is the real one in ghosts', async () => {
        await show(reader('z', new Promise(() => {})));

        expect(heading().querySelector('.h-\\[1lh\\]')).toBeTruthy();
        expect(document.querySelector('.min-h-\\[42px\\]')).toBeTruthy();
        // The live status says it loads, once; the ghost heading is named "Article".
        expect(document.body.textContent?.match(/Loading article/g)).toHaveLength(1);
        expect(heading().textContent).toBe('Article');
    });

    test("two quick Nexts end on the second article, never showing the first one's title", async () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, A);

        const first = Promise.withResolvers<ItemResponse | null>();
        const second = Promise.withResolvers<ItemResponse | null>();
        const { rerender } = await show(reader('a', settled(A)));

        await act(async () => rerender(reader('b', first.promise)));
        expect(heading().textContent).toBe('Article B');

        await act(async () => rerender(reader('c', second.promise)));
        expect(heading().textContent).not.toContain('Article B');

        await act(async () => second.resolve(C));
        await act(async () => first.resolve(B));

        await waitFor(() => expect(screen.getByText('Body of Article C')).toBeTruthy());
        expect(heading().textContent).toBe('Article C');
        expect(screen.queryByText('Body of Article B')).toBeNull();
    });

    test('after Next, focus moves to the new title; on a first load it does not', async () => {
        const scrolled = spyOn(window, 'scrollTo').mockImplementation(() => {});
        const { rerender } = render(reader('a', settled(A)), { wrapper: Session });

        await screen.findByRole('heading', { level: 1, name: 'Article A' });
        expect(document.activeElement).not.toBe(heading());
        expect(scrolled).not.toHaveBeenCalled();

        fireEvent.click(screen.getAllByRole('link', { name: /Article B/ })[0] as HTMLElement);
        rerender(reader('b', settled(B)));

        const next = await screen.findByRole('heading', { level: 1, name: 'Article B' });

        await waitFor(() => expect(document.activeElement).toBe(next));
        expect(scrolled).toHaveBeenCalledWith(0, 0);
        expect(readerNav?.getState().steppedTo).toBeNull();
        scrolled.mockRestore();
    });

    // Opened from its list's row, the reader starts focus at the title, not on the hidden list behind it.
    test('opened from its list, focus starts at the title; a plain load leaves it', async () => {
        startOpenedFrom = { href: '/category/design', shortId: 'a' };

        const { unmount } = render(reader('a', settled(A)), { wrapper: Session });
        const title = await screen.findByRole('heading', { level: 1, name: 'Article A' });

        await waitFor(() => expect(document.activeElement === title).toBe(true));
        unmount();

        startOpenedFrom = null;
        render(reader('a', settled(A)), { wrapper: Session });

        const plain = await screen.findByRole('heading', { level: 1, name: 'Article A' });

        expect(document.activeElement === plain).toBe(false);
    });

    test('a 404 from the browser read shows the not-found state', async () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, A);
        api.answer('GET', '/api/items/a', { status: 404, body: { error: 'item_not_found' } });
        api.answer('GET', '/api/items', { body: { items: [], nextCursor: null, asOf: new Date().toISOString() } });
        render(reader('a', new Promise(() => {})), { wrapper: Session });

        await act(() => reloadList(client, ITEMS_KEY));

        expect((await screen.findByRole('heading', { level: 1, name: 'This Article Isn’t Here' })).textContent).toBeTruthy();
    });

    // The server couldn't say (undefined), the browser's read fails too: the article's own error, never the account page.
    test('an article that fails to load shows its own error with Back and Try again, and Try again reads it', async () => {
        // 403 is neither gone (404) nor signed out (401), and isn't retried, so the failure shows at once.
        api.answer('GET', '/api/items/a', { status: 403, body: { error: 'forbidden' } });
        await show(reader('a', settled(undefined)));

        // The page's one heading, so a screen reader can land on it.
        expect((await screen.findByRole('heading', { level: 1, name: 'This Article Didn’t Show Up' })).textContent).toBeTruthy();
        expect(screen.getByRole('link', { name: /Back/ })).toBeTruthy();

        api.answer('GET', '/api/items/a', { body: A });
        await act(async () => screen.getByRole('button', { name: 'Try Again' }).click());

        expect((await screen.findByRole('heading', { level: 1, name: 'Article A' })).textContent).toBeTruthy();
    });

    test('Back calls router.back when opened from this list, else links to the list', async () => {
        startOpenedFrom = { href: '/category/design', shortId: 'a' };

        const { unmount } = render(reader('a', settled(A)), { wrapper: Session });

        fireEvent.click(await findLive('link', 'Back'));
        expect(backs.count).toBe(1);
        expect(readerNav?.getState().openedFrom).toBeNull();
        unmount();

        // Left from another list's row (or a Ctrl-click that opened a tab): not this list, so it's forgotten.
        startOpenedFrom = { href: '/feed/f-css', shortId: 'a' };
        render(reader('a', settled(A)), { wrapper: Session });

        const back = await findLive('link', 'Back');

        expect(readerNav?.getState().openedFrom).toBeNull();
        expect(back.getAttribute('href')).toBe('/category/design');
        fireEvent.click(back);
        expect(backs.count).toBe(1);
    });

    test('Back forgets the list when its row opened another article and no step led here', async () => {
        startOpenedFrom = { href: '/category/design', shortId: 'x' };
        render(reader('a', settled(A)), { wrapper: Session });

        fireEvent.click(await findLive('link', 'Back'));
        expect(readerNav?.getState().openedFrom).toBeNull();
        expect(backs.count).toBe(0);
    });

    test("a missing article's Newest row steps on, so Back still leads to the list, never to the missing article", async () => {
        const page: ItemListResponse = { items: [summary('n1', 'Newest one'), summary('n2', 'Newest two')], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };
        const n1 = { item: detail('n1', 'Newest one'), newer: null, older: neighbour('n2', 'Newest two') } satisfies ItemResponse;

        startOpenedFrom = { href: '/category/design', shortId: 'gone' };
        api.answer('GET', '/api/items', { body: page });

        const { rerender } = render(reader('gone', settled(null)), { wrapper: Session });

        fireEvent.click(await screen.findByRole('link', { name: /Newest one/ }));
        expect(readerNav?.getState().steppedTo).toBe('n1');

        rerender(reader('n1', settled(n1)));
        await screen.findByRole('heading', { level: 1, name: 'Newest one' });
        expect(readerNav?.getState().openedFrom).toEqual({ href: '/category/design', shortId: 'n1' });

        fireEvent.click(await findLive('link', 'Back'));
        expect(backs.count).toBe(1);
    });

    test('a stale steppedTo for another article is cleared on a plain mount', async () => {
        const { rerender } = render(reader('a', settled(A)), { wrapper: Session });

        await screen.findByRole('heading', { level: 1, name: 'Article A' });
        act(() => readerNav?.getState().setSteppedTo('elsewhere'));
        rerender(reader('b', settled(B)));
        await screen.findByRole('heading', { level: 1, name: 'Article B' });

        expect(readerNav?.getState().steppedTo).toBeNull();
    });
});

// A library that isn't the reader's own: every link on the reading page comes from the source.
const ELSEWHERE: LibrarySource = {
    ...READER_SOURCE,
    places: {
        list: () => '/discover' as never,
        article: (scope, shortId) => `/discover/${scope.kind === 'all' ? 'all' : scope.slug}/${shortId}` as never,
        feed: (slug) => `/discover#${slug}` as never,
        category: (slug) => `/discover#${slug}` as never,
        back: 'Discover',
    },
};

function elsewhere(element: ReactNode) {
    return <LibrarySourceContext value={ELSEWHERE}>{element}</LibrarySourceContext>;
}

function hrefs(name: RegExp) {
    return [...document.querySelectorAll('a')].filter((link) => name.test(link.textContent ?? '')).map((link) => link.getAttribute('href'));
}

describe("a source's own places", () => {
    test('lead Back, the byline and the neighbours', async () => {
        await show(elsewhere(reader('a', settled(A))));

        expect(await screen.findByRole('heading', { level: 1, name: 'Article A' })).toBeTruthy();
        // The Back row, the docked bar and the phone bar.
        expect(hrefs(/^Back$/)).toEqual(['/discover', '/discover', '/discover']);
        expect(hrefs(/^CSS-Tricks$/)).toEqual(['/discover#f-css']);
        expect(new Set(hrefs(/Article [ZB]$/))).toEqual(new Set(['/discover/design/z', '/discover/design/b']));
    });

    test('lead the loading screen', async () => {
        client.setQueryData(itemQuery(DESIGN, 'a').queryKey, A);
        await show(elsewhere(<ReaderLoading scope={DESIGN} shortId="b" />));

        expect(hrefs(/^Back$/)).toEqual(['/discover']);
        expect(hrefs(/^CSS-Tricks$/)).toEqual(['/discover#f-css']);
    });

    test('lead the gone page, which names where it goes', async () => {
        client.setQueryData(itemsKey(DESIGN), { pages: [{ items: [summary('n', 'Newest')], nextCursor: null, asOf: new Date(NOW).toISOString(), hasPictures: null }], pageParams: [null] });
        await show(elsewhere(reader('gone', settled(null))));

        expect((await screen.findByRole('link', { name: 'Go to Discover' })).getAttribute('href')).toBe('/discover');
        expect(screen.getByRole('link', { name: 'Newest' }).getAttribute('href')).toBe('/discover/design/n');
    });

    test("are where a renamed list's address follows to", async () => {
        navigations.length = 0;
        renderHook(() => useCanonicalAddress(DESIGN, 'a'), { wrapper: ({ children }) => <Session>{elsewhere(children)}</Session> });

        act(() => {
            client.setQueryData(categoriesQuery.queryKey, {
                ...CATEGORY_LIST,
                categories: CATEGORY_LIST.categories.map((category) => (category.id === 'design' ? { ...category, slug: 'design-2' } : category)),
            });
        });

        await waitFor(() => expect(navigations).toEqual(['/discover/design-2/a']));
    });
});

describe('ReaderPage slots', () => {
    test("besideFeed sits in the byline, beside the feed's name", async () => {
        await show(<ReaderPage scope={DESIGN} shortId="a" response={settled(A)} besideFeed={<button type="button">Beside</button>} />);

        const beside = await screen.findByRole('button', { name: 'Beside' });

        expect(screen.getAllByRole('button', { name: 'Beside' })).toHaveLength(1);
        expect(within(beside.parentElement!).getByRole('link', { name: 'CSS-Tricks' })).toBeTruthy();
    });

    test('inBar sits in both bars, just before their controls, and not on the page', async () => {
        await show(<ReaderPage scope={DESIGN} shortId="a" response={settled(A)} inBar={<span data-testid="in-bar" />} />);
        await screen.findByRole('heading', { level: 1, name: 'Article A' });

        const slots = screen.getAllByTestId('in-bar');

        expect(slots.map((slot) => slot.closest('.reader-dock, .reader-phone')?.classList[0])).toEqual(['reader-dock', 'reader-phone']);

        for (const slot of slots)
            expect(slot.nextElementSibling?.querySelector('.reader-aa')).toBeTruthy();
    });
});
