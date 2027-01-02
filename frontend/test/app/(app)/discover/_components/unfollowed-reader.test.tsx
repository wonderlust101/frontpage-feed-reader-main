// The reading page of a feed the reader may not follow: every way on leads to Discover, the reader's own lists never change,
// an article is marked read only where they follow its feed, and Follow stands in three places.

import '../../../../helpers/popover';
import { withDom } from '../../../../helpers/dom';
import type { GuestFeedSummary, ItemDetail, ItemNeighbour, ItemResponse, Subscription } from '@frontpage/shared';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, mock, test } from 'bun:test';
import { Activity, useEffect, useState, type ReactNode } from 'react';
import { DiscoverLoading, UnfollowedReader } from '../../../../../src/app/(app)/discover/_components/unfollowed-reader';
import { useReaderNavStore } from '../../../../../src/app/(app)/_lib/reader-nav-store';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { restoreGlobals, setGlobal } from '../../../../helpers/globals';
import { backs } from '../../../../helpers/navigation';
import { FakeIntersectionObserver, resetIntersections } from '../../../../helpers/intersection-observer';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription } from '../../../../helpers/reader';

mock.module('server-only', () => ({}));

const { default: DiscoverArticleNotFound } = await import('../../../../../src/app/(app)/discover/[feed]/[article]/not-found');

withDom();

const NASA: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'NASA', slug: 'nasa', categoryId: 'science', siteUrl: 'https://nasa.gov', iconUrl: null, description: 'Space.', isFailing: false };
const NOW = new Date().toISOString();
// Followed last week, filed in the reader's own Design.
const FOLLOWED: Subscription = { ...subscription('s-nasa', NASA.id, 'NASA', 'design'), slug: 'nasa' };

const ITEM: ItemDetail = {
    id: 'i1', shortId: 'x7Kp2mQa', title: 'Hubble spots a star', url: 'https://nasa.gov/hubble', author: null, summary: '', imageUrl: null, publishedAt: NOW, sortAt: NOW, firstSeenAt: NOW,
    feed: { id: NASA.id, title: 'NASA', slug: 'nasa', iconUrl: null, categoryId: 'science', health: 'active', language: null },
    hasFullContent: true, isLinkOnly: false, discussionUrl: null, isRead: false, contentHtml: '<p>The story</p>', updatedAt: null, readingMinutes: 2,
};

const ARTICLE: ItemResponse = { item: ITEM, newer: neighbour('n1', 'The newer one'), older: neighbour('o1', 'The older one') };

let api: ApiStub;
let reader: QueryClient | undefined;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    reader = undefined;
});

function neighbour(shortId: string, title: string): ItemNeighbour {
    return { id: `id-${shortId}`, shortId, title, sortAt: NOW, isRead: false, feed: { id: NASA.id, title: 'NASA', slug: 'nasa', iconUrl: null } };
}

function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

// The reader's own cache, around the page's.
function Probe() {
    const client = useQueryClient();

    useEffect(() => {
        reader = client;
    });

    return null;
}

async function show(page: ReactNode, followed: Subscription[] = []) {
    await act(async () => {
        render(
            <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions: followed }, preferences: PREFERENCES }}>
                <Probe />
                {page}
            </ReaderScreen>,
        );
    });
}

function article(response: ItemResponse | null | 'unanswered' = ARTICLE) {
    return <UnfollowedReader feed={NASA} shortId={ITEM.shortId} response={settled(response === 'unanswered' ? undefined : response)} pace="About 3 articles a day" more={[{ ...ITEM, id: 'i-m1', shortId: 'm1', title: 'Another story' }]} />;
}

// The reader's All Items, read before this page opens and holding the article.
function InReadersList({ isRead }: { isRead: boolean }) {
    const client = useQueryClient();

    useState(() => client.setQueryData(['items', 'all'], { pages: [{ items: [{ ...ITEM, isRead }], nextCursor: null, asOf: NOW, hasPictures: null }], pageParams: [null] }));

    return null;
}

// The reader came from Discover, as a press there leaves it.
function FromDiscover() {
    const nav = useReaderNavStore();

    useState(() => nav.getState().setOpenedFrom({ href: '/discover', shortId: ITEM.shortId }));

    return null;
}

// Everything the reader's cache holds.
function readersLists() {
    return JSON.stringify(reader?.getQueryCache().getAll().map((query) => [query.queryKey, query.state.data]));
}

function hrefs(name: string | RegExp) {
    return screen.getAllByRole('link', { name, hidden: true }).map((link) => link.getAttribute('href'));
}

async function menuItems() {
    act(() => screen.getByRole('button', { name: `More actions for ${ITEM.title}` }).click());
    await waitFor(() => expect(screen.queryAllByRole('menuitem').length > 0).toBe(true));

    return screen.getAllByRole('menuitem').map((item) => item.textContent);
}

describe('UnfollowedReader', () => {
    test('shows the article, with Back and the trail leading to Discover', async () => {
        await show(article());

        expect(screen.getByRole('heading', { level: 1, name: ITEM.title })).toBeTruthy();
        expect(screen.getByText('The story')).toBeTruthy();
        expect(new Set(hrefs('Back'))).toEqual(new Set(['/discover']));

        const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });

        expect(within(trail).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([['Discover', '/discover'], ['Science', '/discover#science']]);
        expect(hrefs(/^NASA/)).toEqual(['/discover?feed=nasa']);
    });

    test("more from the feed in place of the article's neighbours, in the margin and at the end, calling nothing unread", async () => {
        await show(article());

        expect(screen.getAllByRole('region', { name: /^More from NASA/, hidden: true }).map((region) => region.getAttribute('aria-label'))).toEqual(['More from NASA, after the article', 'More from NASA']);
        expect(hrefs('Another story')).toEqual(['/discover/nasa/m1', '/discover/nasa/m1']);
        expect(screen.queryByText(/^Next in/)).toBeNull();
        expect(screen.queryByText('The older one')).toBeNull();
        expect(screen.queryAllByRole('link', { name: /unread/i }).length).toBe(0);
    });

    // Beside Follow a phone has no room for it: there the line with the time has it.
    test("an article's author shows once: with the time on a narrow page, else beside the feed's name", async () => {
        await show(article({ ...ARTICLE, item: { ...ITEM, author: 'Ada Park' } }));

        const [byName, byTime] = screen.getAllByText('Ada Park').map((name) => name.parentElement!);

        expect(byName?.className).toContain('@max-[36em]:hidden');
        expect(byName?.closest('.flex-wrap')?.textContent).toContain('NASA');
        expect(byTime?.className).toContain('@min-[36em]:hidden');
        expect(byTime?.closest('p')?.textContent).toMatch(/^By Ada Park · .*2 min read$/);
    });

    test('a feed the reader does not follow: nothing is sent, their lists stay as they were, and no menu offers a mark', async () => {
        await show(article());

        const before = readersLists();

        expect(await menuItems()).toEqual(['Open Original (opens in a new tab)', 'Copy Link']);
        // The press without the visit: happy-dom would load the site.
        document.addEventListener('click', (event) => event.preventDefault(), { once: true, capture: true });
        await act(async () => screen.getByRole('menuitem', { name: /^Open Original/ }).click());
        expect(readersLists()).toBe(before);
        expect(reader?.getQueryCache().getAll().map((query) => query.queryKey[0]).sort()).toEqual(['categories', 'item-counts', 'preferences', 'session-user', 'subscriptions']);
        expect(api.requests).toEqual([]);
    });

    test("a feed they follow: opening the article marks it read, in the reader's own category, and the menu can take it back", async () => {
        const counts = { total: { items: 10, unread: 3 }, categories: [], feeds: [{ feedId: NASA.id, categoryId: 'design', items: 5, unread: 1 }] };

        api.answer('PUT', '/api/items/read', { body: { updated: ['i1'], counts } }, { body: { updated: ['i1'], counts } });

        const categories = { ...CATEGORY_LIST, feeds: [{ feedId: NASA.id, unread: 2 }] };

        await act(async () => {
            render(
                <ReaderScreen lists={{ categories, subscriptions: { subscriptions: [FOLLOWED] }, preferences: PREFERENCES }}>
                    <Probe />
                    {article()}
                </ReaderScreen>,
            );
        });
        await waitFor(() => expect(api.requests).toMatchObject([{ method: 'PUT', path: '/api/items/read', body: { itemIds: ['i1'], isRead: true } }]));

        // Design had 3 unread.
        await waitFor(() => expect(reader?.getQueryData<typeof CATEGORY_LIST>(['categories'])?.categories[0]?.unread).toBe(2));
        expect((await menuItems())[0]).toBe('Mark as Unread');
        await act(async () => screen.getByRole('menuitem', { name: 'Mark as Unread' }).click());
        await waitFor(() => expect(api.requests.at(-1)?.body).toEqual({ itemIds: ['i1'], isRead: false }));
    });

    // The public catalogue calls every article unread.
    test("an article the reader's own list has as read stays read, even when a mark fails", async () => {
        api.answer('PUT', '/api/items/read', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
        await show(<><InReadersList isRead />{article()}</>, [FOLLOWED]);

        // Opening it sends nothing and moves no count.
        expect((await menuItems())[0]).toBe('Mark as Unread');
        expect(api.requests).toEqual([]);
        expect(reader?.getQueryData<typeof CATEGORY_LIST>(['categories'])?.categories[0]?.unread).toBe(3);

        await act(async () => screen.getByRole('menuitem', { name: 'Mark as Unread' }).click());
        await waitFor(() => expect(api.requests).toMatchObject([{ method: 'PUT', body: { itemIds: ['i1'], isRead: false } }]));
        expect(reader?.getQueryData<{ pages: [{ items: [ItemDetail] }] }>(['items', 'all'])?.pages[0].items[0].isRead).toBeTrue();
        expect((await menuItems())[0]).toBe('Mark as Unread');
    });

    test('a read mark that fails leaves the article unread, and the counts as they were', async () => {
        api.answer('PUT', '/api/items/read', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
        await show(<><InReadersList isRead={false} />{article()}</>, [FOLLOWED]);

        await waitFor(() => expect(api.requests).toHaveLength(1));
        expect((await menuItems())[0]).toBe('Mark as Read');
        expect(reader?.getQueryData<{ pages: [{ items: [ItemDetail] }] }>(['items', 'all'])?.pages[0].items[0].isRead).toBeFalse();
        expect(reader?.getQueryData<typeof CATEGORY_LIST>(['categories'])?.categories[0]?.unread).toBe(3);
    });

    test('two marks that are both refused leave it as the reader has it', async () => {
        const refused = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

        api.answer('PUT', '/api/items/read', { held: true, ...refused }, refused);
        await show(<><InReadersList isRead={false} />{article()}</>, [FOLLOWED]);
        await waitFor(() => expect(api.requests).toHaveLength(1));
        await menuItems();
        await act(async () => screen.getByRole('menuitem', { name: 'Mark as Unread' }).click());
        await act(async () => api.release());

        await waitFor(() => expect(api.requests).toHaveLength(2));
        await waitFor(() => expect(reader?.isMutating()).toBe(0));
        expect((await menuItems())[0]).toBe('Mark as Read');
    });

    // TanStack would drop an unwatched query after 5 minutes, while Next still keeps the page.
    test('a page shown again long after still has its category in the trail', async () => {
        const page = (mode: 'visible' | 'hidden') => (
            <ReaderScreen>
                <Activity mode={mode}>{article()}</Activity>
            </ReaderScreen>
        );
        const { rerender } = render(page('visible'));

        jest.useFakeTimers();

        try {
            await act(async () => rerender(page('hidden')));
            act(() => void jest.advanceTimersByTime(6 * 60_000));
        } finally {
            jest.useRealTimers();
        }

        await act(async () => rerender(page('visible')));

        expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Discover', 'Science']);
        expect(api.requests).toEqual([]);
    });

    test('opened from Discover, Back goes through the history', async () => {
        backs.count = 0;
        await show(<><FromDiscover />{article()}</>);
        await act(async () => screen.getAllByRole('link', { name: 'Back' })[0]?.click());

        expect(backs.count).toBe(1);
    });

    // Next keeps a page and shows it again: by then the reader may follow the feed.
    test('followed since, the article is marked read when the reader comes back to it', async () => {
        const counts = { total: { items: 10, unread: 3 }, categories: [], feeds: [] };
        const page = (mode: 'visible' | 'hidden') => (
            <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions: [] }, preferences: PREFERENCES }}>
                <Probe />
                <Activity mode={mode}>{article()}</Activity>
            </ReaderScreen>
        );

        api.answer('PUT', '/api/items/read', { body: { updated: ['i1'], counts } });

        const { rerender } = render(page('visible'));

        await act(async () => rerender(page('hidden')));
        await act(async () => void reader?.setQueryData(['subscriptions'], { subscriptions: [FOLLOWED] }));
        expect(api.requests).toEqual([]);
        await act(async () => rerender(page('visible')));
        await waitFor(() => expect(api.requests).toMatchObject([{ method: 'PUT', body: { itemIds: ['i1'], isRead: true } }]));
    });

    test('an article that has gone says so, with the way to Discover and the feed\'s newest', async () => {
        api.answer('GET', '/api/guest/items', { body: { items: [{ ...ITEM, id: 'i2', shortId: 'n2', title: 'Newest one' }], nextCursor: null, asOf: NOW, hasPictures: null } });
        await show(article(null));

        expect(screen.getByRole('heading', { level: 1, name: 'This Article Isn’t Here' })).toBeTruthy();
        expect(hrefs('Go to Discover')).toEqual(['/discover']);
        await waitFor(() => expect(hrefs('Newest one')).toEqual(['/discover/nasa/n2']));
        expect(screen.getByText('Newest in NASA')).toBeTruthy();
    });

    test('a read that failed on the server is tried again in the browser', async () => {
        api.answer('GET', `/api/guest/items/${ITEM.shortId}`, { body: ARTICLE });
        await show(article('unanswered'));

        expect(await screen.findByRole('heading', { level: 1, name: ITEM.title })).toBeTruthy();
        expect(api.requests.map((sent) => sent.path)).toEqual([`/api/guest/items/${ITEM.shortId}`]);
    });
});

describe('Follow in three places', () => {
    const follows = (word: 'Follow' | 'Following') => screen.queryAllByRole('button', { name: new RegExp(`^${word}\\b`), hidden: true });

    beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

    afterEach(() => {
        resetIntersections();
        restoreGlobals();
    });

    test('beside the name, in both bars and after the last line, before more from the feed; one press changes all of them', async () => {
        const made = { ...FOLLOWED, createdAt: NOW };

        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [made], newCategoryIds: [], newSubscriptionIds: [made.id] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        await show(article());

        const byline = screen.getByRole('link', { name: /^NASA/ }).closest('.flex-wrap')!;
        const end = screen.getByRole('region', { name: 'Follow NASA' });
        const more = screen.getByRole('region', { name: 'More from NASA, after the article' });
        const homes = [byline, document.querySelector('.reader-dock')!, document.querySelector('.reader-phone')!, end];

        expect(follows('Follow').length).toBe(4);
        expect(homes.map((home) => follows('Follow').filter((button) => home.contains(button)).length)).toEqual([1, 1, 1, 1]);
        expect(byline.textContent).toContain('About 3 articles a day');
        expect(Boolean(end.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTrue();
        expect(Boolean(screen.getByText('The story').compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTrue();

        await act(async () => follows('Follow').at(-1)?.click());
        await waitFor(() => expect(follows('Following').length).toBe(4));
        expect(follows('Follow').length).toBe(0);
        // Not opened again: the article stays as unread as the reader's new feed has it.
        expect(api.requests.map((sent) => sent.path)).toEqual(['/api/subscriptions/catalogue', '/api/categories']);
    });

    test("the bar's steps aside while the last one is in sight, unless it has the keyboard's focus", async () => {
        await show(article());

        const last = follows('Follow').find((button) => button.closest('section'))!;
        const isAroundLast = (target: Element) => target.contains(last) && target.closest('section') !== null;
        const observer = FakeIntersectionObserver.made.find((entry) => entry.isConnected && entry.targets.some(isAroundLast))!;
        const inBar = document.querySelector('.reader-dock button:not([title], [tabindex])')!.parentElement!;
        const drive = (isIntersecting: boolean) => {
            const entry = { isIntersecting } as IntersectionObserverEntry;

            act(() => observer.callback([entry], observer as unknown as IntersectionObserver));
        };

        expect(inBar.className).not.toContain('invisible');
        drive(true);
        expect(inBar.className).toContain('not-has-focus-visible:invisible');
        drive(false);
        expect(inBar.className).not.toContain('invisible');
    });

    test('on phones the bar leaves out the title', async () => {
        await show(article());

        const titles = [...document.querySelectorAll('button[title="Back to the top"]')].map((button) => [Boolean(button.closest('.reader-phone')), button.className.includes('max-sm:hidden')]);

        expect(titles).toEqual([[false, false], [true, true]]);
    });
});

describe('around it', () => {
    test('the loading screen leads back to Discover, and asks for nothing', async () => {
        await show(<DiscoverLoading shortId={ITEM.shortId} />);

        expect(screen.getByText('Loading article')).toBeTruthy();
        expect(hrefs('Back')).toEqual(['/discover']);
        expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Discover']);
        expect(document.querySelector<HTMLElement>('.h-\\[3px\\]')?.style.background).toBe('var(--color-skeleton)');
    });

    test('an address that leads nowhere: to Discover, or the reader\'s own newest articles', async () => {
        api.answer('GET', '/api/items', { body: { items: [{ ...ITEM, shortId: 'm1', title: 'One of mine' }], nextCursor: null, asOf: NOW, hasPictures: null } });
        await show(<DiscoverArticleNotFound />);

        expect(screen.getByRole('heading', { level: 1, name: 'This Article Isn’t Here' })).toBeTruthy();
        expect(hrefs('Go to Discover')).toEqual(['/discover']);
        await waitFor(() => expect(hrefs('One of mine')).toEqual(['/all/m1']));
    });
});
