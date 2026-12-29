// GuestListPage: the cookie's layout in the server's HTML, the server's first page drawn unread with no read of its own,
// a ⋯ with only what a guest can do, the account offer at the end, and the quiet and waiting states.

import '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { GuestFeedSummary, ItemListResponse, ItemSummary } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ARTICLE_CHECK_MS } from '../../../../src/app/(app)/_hooks/use-article-check';
import { GuestListPage } from '../../../../src/app/(app)/_components/guest-list-page';
import { GuestShell } from '../../../../src/app/(app)/_components/guest-shell';
import type { ListPageProps } from '../../../../src/app/(app)/_components/list-frame';
import { GUEST_LAYOUTS_COOKIE, parseGuestLayouts } from '../../../../src/features/guest/guest-layouts';
import { guestLists } from '../../../../src/features/guest/guest-library';
import { unreadOnlyCookie } from '../../../../src/features/items/unread-only';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { resetMedia, setMedia } from '../../../helpers/media';

withDom();

const FEED_A: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null, description: '', isFailing: false };

const FEED_B: GuestFeedSummary = { id: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', title: 'The Verge', slug: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', categoryId: 'technology', siteUrl: 'https://theverge.com', iconUrl: null, description: '', isFailing: false };

const NOW = new Date().toISOString();

const WORLD_NEWS = { kind: 'category', id: 'world-news', slug: 'world-news' } as const;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    localStorage.clear();
});

afterEach(() => {
    resetMedia();
    api.restore();
    localStorage.clear();
    document.cookie = unreadOnlyCookie(false);
    document.cookie = `${GUEST_LAYOUTS_COOKIE}=; path=/; max-age=0`;
});

// A promise that has already answered, as React reads it without suspending (the server's render included).
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

function item(id: string, feed: GuestFeedSummary): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: feed.id, title: feed.title, slug: feed.id, categoryId: feed.categoryId, iconUrl: null, health: 'active', language: null },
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

// The page inside the guest's shell, as the layout builds it from the feeds and the layout cookie. The browser holds the
// same cookie the server read, and the shell reads it again when counts arrive.
function guestPage(props: Partial<ListPageProps> & Pick<ListPageProps, 'scope'>, layoutCookie?: string) {
    if (layoutCookie)
        document.cookie = `${GUEST_LAYOUTS_COOKIE}=${layoutCookie}; path=/`;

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
    test('has no check for new articles', async () => {
        const timers = spyOn(globalThis, 'setInterval');

        answerCounts();
        await show(guestPage({ scope: { kind: 'all' }, title: 'Front Page' }));

        expect(timers.mock.calls.filter(([, ms]) => ms === ARTICLE_CHECK_MS)).toHaveLength(0);
        timers.mockRestore();
    });

    // The server's HTML is the list's skeleton (day headings need the visitor's clock), already in the cookie's layout.
    test('the server draws the page in its layout from the cookie', () => {
        const html = renderToString(guestPage({ scope: { kind: 'all' }, title: 'Front Page' }, 'all:c'));

        expect(html).toContain('data-layout="cards"');
    });

    test('a feed without a layout of its own follows its category\'s from the cookie', () => {
        const html = renderToString(guestPage({ scope: { kind: 'feed', id: FEED_A.id, slug: FEED_A.id }, title: 'BBC News' }, 'all:c,c/world-news:m'));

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

        expect(menuItems('World News')).toEqual(['Change Color', 'Listfrom Front Page', 'Media', 'Cards', 'Create an Account']);
    });

    // A menu item, so the arrows reach it; the note describes it, and its width is the menu's own (it never widens it).
    test('the ⋯ ends with a note on what an account adds, linking to sign-up', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }));
        menuItems('World News');

        const link = screen.getByRole('menuitem', { name: 'Create an Account' });
        const note = document.getElementById(link.getAttribute('aria-describedby') ?? '');

        expect(link.getAttribute('href')).toBe('/sign-up');
        expect(note?.textContent).toBe('Rename, pin and make your own categories with an account.');
        expect(link.parentElement?.className).toContain('w-0 min-w-full');
        // Not a menu item itself: the menu's own children stay menu items (the note is read through the link).
        expect(link.parentElement?.getAttribute('role')).toBe('none');
        expect(screen.queryByRole('menuitem', { name: /Pin|Rename|Delete|Unsubscribe/ })).toBeNull();
    });

    // The popover closes on any link itself; the touch sheet relies on the menu's close, as its other links do.
    test('on touch, the note\'s link closes the sheet, as the menu\'s other links do', async () => {
        setMedia('(pointer: coarse)', true);
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }));
        act(() => screen.getByRole('button', { name: 'Actions for World News' }).click());
        await waitFor(() => expect(document.querySelector('dialog[open]') !== null).toBeTrue());

        const link = screen.getByRole('menuitem', { name: 'Create an Account' });

        // Kept from navigating (happy-dom has no router); the link's own click handler still runs.
        link.addEventListener('click', (event) => event.preventDefault(), { once: true });
        act(() => link.click());

        await waitFor(() => expect(document.querySelector('dialog[open]') === null).toBeTrue());
    });

    test('a feed\'s ⋯ offers only the Layout group', async () => {
        answerCounts();
        await show(guestPage({ scope: { kind: 'feed', id: FEED_A.id, slug: FEED_A.id }, title: 'BBC News' }));

        expect(menuItems('BBC News')).toEqual(['Listfrom World News', 'Media', 'Cards', 'Create an Account']);
    });

    test('a category the feed list has no feed for waits calmly, with nothing a reader adds or moves', async () => {
        answerCounts();
        await show(guestPage({ scope: { kind: 'category', id: 'science', slug: 'science' }, title: 'Science', firstPage: settled({ ...PAGE, items: [] }) }));

        expect(screen.getByRole('heading', { name: 'No Articles Yet' })).toBeTruthy();
        expect(screen.getByText('New articles will show up here as their sites post them.')).toBeTruthy();
        expect(screen.queryByText(/New feeds can take/)).toBeNull();
        expect(screen.queryByRole('link', { name: 'Move Feeds Here' })).toBeNull();
        expect(screen.queryByText(/No Feeds in/)).toBeNull();
    });

    test('the list ends with the account offer under "That\'s Everything"', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }));

        const offer = screen.getByRole('region', { name: 'With an Account' });

        expect(screen.getByText('That’s Everything').compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test('no account offer while there are more articles to load', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS, firstPage: settled({ ...PAGE, nextCursor: 'next' }) }));

        expect(screen.getByRole('button', { name: /Load \d+ More/ })).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'With an Account' })).toBeNull();
    });

    // As the list header's: the category's CSS variable, which the device's own colour choice sets.
    test('Media rows take the category\'s colour from the device, not the catalogue\'s preset', async () => {
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }, 'c/world-news:m'));
        await waitFor(() => expect(document.querySelector('[style*="--picture-field"]') !== null).toBeTrue());

        const field = document.querySelector<HTMLElement>('[style*="--picture-field"]')?.style.getPropertyValue('--picture-field');

        expect(field).toStartWith('var(--category-world-news');
    });

    test('a feed with nothing in 30 days is quiet: why, and its site', async () => {
        api.answer('GET', '/api/guest/items/counts', {
            body: { total: { items: 0, unread: 0 }, categories: [{ categoryId: 'world-news', items: 0, unread: 0 }], feeds: [{ feedId: FEED_A.id, items: 0, unread: 0 }] },
        });
        await show(guestPage({ scope: { kind: 'feed', id: FEED_A.id, slug: FEED_A.id }, title: 'BBC News', firstPage: settled({ ...PAGE, items: [] }) }));

        await waitFor(() => expect(screen.queryByText('No articles in the last 30 days') !== null).toBeTrue());
        expect(screen.getByRole('heading', { level: 2, name: 'Nothing in the Last 30 Days' })).toBeTruthy();
        expect(screen.getByText('BBC News has gone quiet. When it posts again, you’ll see it here.')).toBeTruthy();

        const site = screen.getByRole('link', { name: 'Open bbc.co.uk (opens in new tab)' });

        expect(site.getAttribute('href')).toBe('https://bbc.co.uk');
        expect(site.getAttribute('target')).toBe('_blank');
    });

    test('with Unread only, a guest\'s read feed is still caught up, not quiet', async () => {
        document.cookie = unreadOnlyCookie(true);
        api.answer('GET', '/api/guest/items/counts', {
            body: { total: { items: 2, unread: 0 }, categories: [{ categoryId: 'world-news', items: 2, unread: 0 }], feeds: [{ feedId: FEED_A.id, items: 2, unread: 0 }] },
        });
        api.answer('GET', '/api/guest/items', { body: { ...PAGE, items: [] } });
        await show(guestPage({ scope: { kind: 'feed', id: FEED_A.id, slug: FEED_A.id }, title: 'BBC News', firstPage: settled(null), unreadOnly: true }));

        await waitFor(() => expect(screen.queryByRole('heading', { name: 'You’ve Read Everything' }) !== null).toBeTrue());
        expect(screen.queryByText(/has gone quiet/)).toBeNull();
    });

    test('with Unread only, nothing says everything is read before the counts are in', async () => {
        document.cookie = unreadOnlyCookie(true);
        api.answer('GET', '/api/guest/items/counts', {
            held: true,
            body: { total: { items: 9, unread: 7 }, categories: [{ categoryId: 'world-news', items: 2, unread: 0 }, { categoryId: 'technology', items: 7, unread: 7 }], feeds: [{ feedId: FEED_A.id, categoryId: 'world-news', items: 2, unread: 0 }, { feedId: FEED_B.id, categoryId: 'technology', items: 7, unread: 7 }] },
        });
        api.answer('GET', '/api/guest/items', { body: { ...PAGE, items: [] } });
        await show(guestPage({ scope: WORLD_NEWS, firstPage: settled(null), unreadOnly: true }));

        await waitFor(() => expect(screen.queryByRole('heading', { name: 'World News Is All Read' }) !== null).toBeTrue());
        expect(screen.queryByRole('heading', { name: 'You’ve Read Everything' })).toBeNull();

        await act(async () => api.release());
        await waitFor(() => expect(screen.queryByRole('link', { name: 'Read Technology' }) !== null).toBeTrue());
    });

    // The filter is a per-device cookie a guest may not know is on: a feed with no articles is quiet whatever it says.
    test('with Unread only, a feed with nothing in 30 days is still quiet', async () => {
        document.cookie = unreadOnlyCookie(true);
        api.answer('GET', '/api/guest/items/counts', {
            body: { total: { items: 0, unread: 0 }, categories: [{ categoryId: 'world-news', items: 0, unread: 0 }], feeds: [{ feedId: FEED_A.id, items: 0, unread: 0 }] },
        });
        api.answer('GET', '/api/guest/items', { body: { ...PAGE, items: [] } });
        await show(guestPage({ scope: { kind: 'feed', id: FEED_A.id, slug: FEED_A.id }, title: 'BBC News', firstPage: settled(null), unreadOnly: true }));

        await waitFor(() => expect(screen.queryByText(/has gone quiet/) !== null).toBeTrue());
        expect(screen.queryByRole('heading', { name: 'You’ve Read Everything' })).toBeNull();
    });

    // As a reader's No color: the ink pattern, never a grey filled tile.
    test('a category the guest set to No color gives its Media tiles the ink pattern', async () => {
        localStorage.setItem('frontpage-category-fields', JSON.stringify({ 'world-news': 'none' }));
        answerCounts();
        await show(guestPage({ scope: WORLD_NEWS }, 'c/world-news:m'));

        await waitFor(() => expect(document.querySelector('.media-picture') !== null).toBeTrue());
        expect(document.querySelector('[style*="--picture-field"]') === null).toBeTrue();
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
