// GuestListPage: the page's layout from the cookie in the server's HTML, the server's first page drawn unread with no
// read of its own, the browser filling the list with Unread only, and a ⋯ with only what a guest can do.

import '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { GuestFeedSummary, ItemListResponse, ItemSummary } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { GuestListPage } from '../../../../src/app/(app)/_components/guest-list-page';
import { GuestShell } from '../../../../src/app/(app)/_components/guest-shell';
import type { ListPageProps } from '../../../../src/app/(app)/_components/list-frame';
import { parseGuestLayouts } from '../../../../src/features/guest/guest-layouts';
import { guestLists } from '../../../../src/features/guest/guest-library';
import { stubApi, type ApiStub } from '../../../helpers/api';

withDom();

const FEED_A: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null };

const FEED_B: GuestFeedSummary = { id: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', title: 'The Verge', categoryId: 'technology', siteUrl: 'https://theverge.com', iconUrl: null };

const NOW = new Date().toISOString();

const WORLD_NEWS = { kind: 'category', id: 'world-news' } as const;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    localStorage.clear();
});

afterEach(() => {
    api.restore();
    localStorage.clear();
});

// A promise that has already answered, as React reads it without suspending (the server's render included).
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

function item(id: string, feed: GuestFeedSummary): ItemSummary {
    return {
        id,
        feed: { id: feed.id, title: feed.title, categoryId: feed.categoryId, iconUrl: null, health: 'active' },
        title: `Story ${id}`,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: NOW,
        sortAt: NOW,
        firstSeenAt: NOW,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

const PAGE: ItemListResponse = { items: [item('a1', FEED_A), item('a2', FEED_A)], nextCursor: null, asOf: NOW, hasPictures: null };

// The page inside the guest's shell, as the layout builds it from the feeds and the layout cookie.
function guestPage(props: Partial<ListPageProps> & Pick<ListPageProps, 'scope'>, layoutCookie?: string) {
    const lists = settled(guestLists({ feeds: [FEED_A, FEED_B] }, parseGuestLayouts(layoutCookie)));

    return (
        <GuestShell lists={lists} sections={[]} previews={[]} sources={[]} account={null} headerEnd={null}>
            <GuestListPage title="World News" color="var(--color-field-sky)" firstPage={settled(PAGE)} unreadOnly={false} {...props} />
        </GuestShell>
    );
}

function answerCounts() {
    api.answer('GET', '/api/guest/items/counts', { body: { total: { items: 0, unread: 0 }, categories: [], feeds: [] } });
}

async function show(element: ReactElement) {
    await act(async () => void render(element));
}

function menuItems(title: string) {
    act(() => screen.getByRole('button', { name: `Actions for ${title}` }).click());

    return [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((entry) => entry.textContent);
}

describe('GuestListPage', () => {
    // The server's HTML is the list's skeleton (day headings need the visitor's clock), already in the cookie's layout.
    test('the server draws the page in its layout from the cookie', () => {
        const html = renderToString(guestPage({ scope: { kind: 'all' }, title: 'All items' }, 'all:c'));

        expect(html).toContain('data-layout="cards"');
    });

    test('a feed without a layout of its own follows its category\'s from the cookie', () => {
        const html = renderToString(guestPage({ scope: { kind: 'feed', id: FEED_A.id }, title: 'BBC News' }, 'all:c,c/world-news:m'));

        expect(html).toContain('data-layout="media"');
    });

    test('draws the server\'s first page, unread, without reading it again', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }));

        expect(screen.getByRole('link', { name: 'Unread, Story a1' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Unread, Story a2' })).toBeTruthy();
        expect(api.requests.some((request) => request.path === '/api/guest/items')).toBeFalse();
    });

    test('with Unread only and no first page, the browser reads the list', async () => {
        answerCounts();
        api.answer('GET', '/api/guest/items', { body: PAGE });
        await show(guestPage({ scope: WORLD_NEWS, firstPage: settled(null), unreadOnly: true }));

        await waitFor(() => expect(screen.queryByRole('link', { name: 'Unread, Story a1' }) !== null).toBeTrue());
        expect(api.requests.filter((request) => request.path === '/api/guest/items')).toHaveLength(1);
    });

    test('a category\'s ⋯ offers its colour and the Layout group, and nothing a guest can\'t do', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }));

        expect(menuItems('World News')).toEqual(['Change color', 'Listfrom All items', 'Media', 'Cards']);
    });

    test('a feed\'s ⋯ offers only the Layout group', async () => {
        answerCounts();
        await show(guestPage({ scope: { kind: 'feed', id: FEED_A.id }, title: 'BBC News' }));

        expect(menuItems('BBC News')).toEqual(['Listfrom World News', 'Media', 'Cards']);
    });

    test('a category the feed list has no feed for waits calmly, with nothing a reader adds or moves', async () => {
        answerCounts();
        await show(guestPage({ scope: { kind: 'category', id: 'science' }, title: 'Science', firstPage: settled({ ...PAGE, items: [] }) }));

        expect(screen.getByRole('heading', { name: 'No articles yet' })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Move feeds here' })).toBeNull();
        expect(screen.queryByText(/No feeds in/)).toBeNull();
    });

    // The guest cacheLife profile serves a first page at most 4 minutes old, inside the 5 minutes a list counts as fresh.
    test('a first page 4 minutes old is drawn without reading the list again', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS, firstPage: settled({ ...PAGE, asOf: new Date(Date.now() - 4 * 60_000).toISOString() }) }));
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(api.requests.some((request) => request.path === '/api/guest/items')).toBeFalse();
    });

    test('a first page 6 minutes old would be read again on mount, which is why the profile stays under 5', async () => {
        answerCounts();
        api.answer('GET', '/api/guest/items', { body: PAGE });
        await show(guestPage({ scope: WORLD_NEWS, firstPage: settled({ ...PAGE, asOf: new Date(Date.now() - 6 * 60_000).toISOString() }) }));

        await waitFor(() => expect(api.requests.filter((request) => request.path === '/api/guest/items')).toHaveLength(1));
    });
});
