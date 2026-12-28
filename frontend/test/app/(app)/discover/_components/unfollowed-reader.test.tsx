// The reading page of a feed the reader may not follow: every way on leads to Discover, the reader's own lists never change,
// and an article is marked read only where they follow its feed.

import '../../../../helpers/popover';
import { withDom } from '../../../../helpers/dom';
import { linkProps } from '../../../../helpers/link';
import type { GuestFeedSummary, ItemDetail, ItemNeighbour, ItemResponse, Subscription } from '@frontpage/shared';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { Activity, useEffect, type ReactNode } from 'react';
import { DiscoverLoading, UnfollowedReader } from '../../../../../src/app/(app)/discover/_components/unfollowed-reader';
import { stubApi, type ApiStub } from '../../../../helpers/api';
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
    feed: { id: NASA.id, title: 'NASA', slug: 'nasa', iconUrl: null, categoryId: 'science', health: 'active' },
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
    return <UnfollowedReader feed={NASA} shortId={ITEM.shortId} response={settled(response === 'unanswered' ? undefined : response)} />;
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

    test('Next and Previous stay in the feed, under Discover, and call nothing unread', async () => {
        await show(article());

        expect(screen.getByRole('heading', { name: 'More from NASA' })).toBeTruthy();
        expect(hrefs(/The newer one/)).toEqual(['/discover/nasa/n1']);
        expect(new Set(hrefs(/The older one/))).toEqual(new Set(['/discover/nasa/o1']));
        expect(screen.queryAllByRole('link', { name: /unread/ }).length).toBe(0);
        expect(linkProps.get('/discover/nasa/o1')?.prefetch).toBeTrue();
    });

    test('a feed the reader does not follow: nothing is sent, their lists stay as they were, and no menu offers a mark', async () => {
        await show(article());

        const before = readersLists();

        expect(await menuItems()).toEqual(['Open Original (opens in a new tab)', 'Copy Link']);
        // The press without the visit: happy-dom would load the site.
        document.addEventListener('click', (event) => event.preventDefault(), { once: true, capture: true });
        await act(async () => screen.getByRole('menuitem', { name: /^Open Original/ }).click());
        expect(readersLists()).toBe(before);
        expect(reader?.getQueryCache().getAll().map((query) => query.queryKey[0]).sort()).toEqual(['categories', 'preferences', 'subscriptions']);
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
