// ListHeader: the identity tile, the title and the trail for each kind of list page, the counts line under it, and
// renaming the page in place from its ⋯ menu.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { ItemCountsResponse, Subscription } from '@frontpage/shared';
import { useInfiniteQuery, type QueryClient } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { Activity } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { ListHeader } from '../../../../src/app/(app)/_components/list-header';
import { PageMenu } from '../../../../src/app/(app)/_components/page-menu';
import { PageRename } from '../../../../src/app/(app)/_components/page-rename';
import { ListRefreshContext } from '../../../../src/app/(app)/_lib/list-refresh';
import { feedStatus } from '../../../../src/app/(app)/_lib/feed-status';
import { categoriesQuery } from '../../../../src/features/categories/categories-query';
import { itemCountsQuery, itemsKey, itemsQuery } from '../../../../src/features/items/items-query';
import { createQueryClient, reloadList } from '../../../../src/lib/query/client';
import { ITEMS_KEY } from '../../../../src/lib/query/keys';
import { readerFeedHref } from '../../../../src/lib/routes';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, found, SharedLibrary, SUBSCRIPTION_LIST, subscription, PREFERENCES, ReaderQueries } from '../../../helpers/reader';

import { LayoutActionsContext, ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { SidebarStoreProvider } from '../../../../src/app/(app)/_lib/sidebar-store';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { stubReadActions } from '../../../helpers/read-actions';

withDom();

const COUNTS: ItemCountsResponse = { total: { items: 214, unread: 12 }, categories: [{ categoryId: 'design', items: 40, unread: 3 }], feeds: [] };

let client: QueryClient;

beforeEach(() => {
    client = createQueryClient();
    seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 12 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
});

afterEach(() => setSystemTime());

// The header's props but its menu: the reader's ⋯ menu, as the reader's list page passes it.
type HeaderProps = Omit<Parameters<typeof ListHeader>[0], 'menu' | 'RenameField'>;

function header(props: HeaderProps) {
    return (
        <ReaderQueries client={client}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
                    <SharedLibrary>
                        <ReadActionsContext value={stubReadActions().actions}>
                            <ListHeader menu={(menu) => <PageMenu scope={props.scope} {...menu} />} RenameField={PageRename} {...props} />
                        </ReadActionsContext>
                    </SharedLibrary>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

function renderHeader(props: HeaderProps, counts: ItemCountsResponse = COUNTS) {
    client.setQueryData(itemCountsQuery.queryKey, counts);

    return render(header(props));
}

const CATEGORY_LIST_KEY = categoriesQuery.queryKey;
const FEED = { kind: 'feed', id: 'f1', slug: 'f1' } as const;
const ERROR_STATUS = feedStatus({ ...subscription('s1', 'f1', 'Broken', null), health: 'error' });
const STALE_STATUS = feedStatus({ ...subscription('s1', 'f1', 'Quiet', null), health: 'stale' });

function seedNewest(sortAt: string | null) {
    const items = sortAt ? [{ id: 'a1', sortAt }] : [];

    client.setQueryData(itemsKey(FEED), { pages: [{ items, nextCursor: null, asOf: sortAt ?? '2026-11-03T00:00:00.000Z' }], pageParams: [null] });
}

describe('ListHeader', () => {
    test('All Items has a title and no breadcrumb', () => {
        renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

        expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
        expect(screen.getByRole('heading', { level: 1, name: 'Front Page' })).toBeTruthy();
    });

    test('a category page shows the trail and the name', () => {
        renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });

        expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
        expect(screen.getByRole('heading', { level: 1, name: 'Design' }).getAttribute('tabindex')).toBe('-1');
    });

    test('a feed page shows the feed sticker tile and links back to its category', () => {
        const { container } = renderHeader({ scope: { kind: 'feed', id: 'f-css', slug: 'f-css' }, title: 'CSS-Tricks', color: 'sky' });

        expect(screen.getByRole('heading', { level: 1, name: 'CSS-Tricks' })).toBeTruthy();
        // The trail's crumb, and on a phone a back link in its place: both to the category.
        expect(screen.getAllByRole('link', { name: 'Design' }).map((link) => link.getAttribute('href'))).toEqual(['/category/design', '/category/design']);
        // Only the tile's sticker is 44px; the crumb's is in em.
        expect(container.querySelectorAll('.size-11:not(.row-menu-trigger)').length).toBe(1);
    });

    test('the counts line reads unread from the sidebar list and the total from the counts', () => {
        const { container } = renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

        expect(container.querySelector('header > div > p')?.textContent).toBe('12 unread · 214 articles');
    });

    test('the front page of a reader without feeds has no counts line, from the server’s first draw on: the page says it itself', () => {
        const props = { scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' } as const;

        seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 0 }, subscriptions: { subscriptions: [] }, preferences: PREFERENCES });

        const server = document.createElement('div');

        server.innerHTML = renderToString(header(props));

        for (const container of [server, renderHeader(props, { total: { items: 0, unread: 0 }, categories: [], feeds: [] }).container]) {
            expect(container.querySelector('h1')?.textContent).toBe('Front Page');
            expect(container.querySelector('header > div > p')).toBeNull();
        }
    });

    test('"N unread" is set in bold ink, and the rest of the line stays meta grey', () => {
        const { container } = renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });
        const line = found(container.querySelector<HTMLElement>('header > div > p') ?? undefined);
        const unread = within(line).getByText('12 unread');

        expect(['font-semibold', 'text-ink'].every((name) => unread.classList.contains(name))).toBe(true);
        expect(line.classList.contains('text-muted')).toBe(true);
    });

    test('with nothing unread, the line says all caught up, with no bold part', () => {
        seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 0 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        const { container } = renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

        expect(container.querySelector('header > div > p')?.textContent).toBe('All caught up · 214 articles');
        expect(container.querySelector('header > div > p .font-semibold') === null).toBe(true);
    });

    // Two lines there, and "5 unread" one: the list would jump as articles arrive.
    test('all caught up in a narrow header leaves the total out, which keeps it to one line', () => {
        seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 0 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

        const total = screen.getByText('· 214 articles');

        expect(total.classList.contains('@max-[20em]:hidden')).toBe(true);
        expect(total.parentElement?.textContent).toBe('All caught up · 214 articles');
    });

    test('unread reaching 0 while the page is open stamps "All caught up" on once; a page opened caught up holds still', async () => {
        const original = HTMLElement.prototype.animate;
        const animated: string[] = [];

        // happy-dom plays no animations: each element's text is noted instead.
        HTMLElement.prototype.animate = function (this: HTMLElement) {
            animated.push(this.textContent ?? '');

            return {} as Animation;
        } as HTMLElement['animate'];

        try {
            seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 0 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

            const opened = renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

            expect(animated).toEqual([]);
            opened.unmount();

            seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 12 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
            renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

            const allRead = { categories: { ...CATEGORY_LIST, unreadTotal: 0 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

            act(() => seedReaderCache(client, allRead));

            await waitFor(() => expect(animated).toEqual(['All caught up · 214 articles']));
            cleanup();
            animated.length = 0;

            // Nor does one Next kept, caught up while the reader was elsewhere.
            seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 12 }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

            // The same element each time: hidden, the page is drawn by nothing but its own news.
            const page = header({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });
            const kept = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{page}</Activity>;
            const { container, rerender } = render(kept('visible'));

            rerender(kept('hidden'));
            seedReaderCache(client, allRead);
            rerender(kept('visible'));
            await waitFor(() => expect(container.querySelector('header > div > p')?.textContent).toBe('All caught up · 214 articles'));
            expect(animated).toEqual([]);
        } finally {
            HTMLElement.prototype.animate = original;
        }
    });

    test('no counts line, and no placeholder, when the counts have no entry for this list', () => {
        const { container } = renderHeader({ scope: { kind: 'category', id: 'film', slug: 'film' }, title: 'Film', color: 'sky' });

        expect(container.querySelector('header > div > p')).toBeNull();
    });

    test('while the counts load, a placeholder holds the line', async () => {
        const api = stubApi();

        api.answer('GET', '/api/items/counts', { held: true, body: COUNTS });

        const { container } = render(header({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' }));

        expect(container.querySelector('header > div > p > span')?.getAttribute('aria-hidden')).toBe('true');

        api.release();
        await waitFor(() => expect(container.querySelector('header > div > p')?.textContent).toBe('3 unread · 40 articles'));
        api.restore();
    });

    test('while the unread counts load, a placeholder holds the line, never "All caught up"', () => {
        client.removeQueries({ queryKey: CATEGORY_LIST_KEY });

        const api = stubApi();

        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });

        const { container } = renderHeader({ scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' });

        expect(container.querySelector('header > div > p > span')?.getAttribute('aria-hidden')).toBe('true');
        api.restore();
    });

    test('the server HTML has no date text', () => {
        const html = renderToString(header({ scope: { kind: 'feed', id: 'f-css', slug: 'f-css' }, title: 'CSS-Tricks', color: 'sky' }));

        expect(html).toContain('CSS-Tricks');
        expect(html).not.toMatch(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b|\d:\d\d|\bago\b/);
    });

    // The guest shell works out the counts after mount, and a streamed page can hydrate after they land: its first paint
    // must still be the server's, or React throws the page's HTML away (#418).
    test('the counts line hydrates as the server drew it, even when the counts came in first', async () => {
        const props = { scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' } as const;
        const container = document.createElement('div');

        container.innerHTML = renderToString(header(props));
        document.body.append(container);
        client.setQueryData(itemCountsQuery.queryKey, COUNTS);

        const mismatches: unknown[] = [];
        let root: Root | undefined;

        await act(async () => {
            root = hydrateRoot(container, header(props), { onRecoverableError: (error) => mismatches.push(error) });
        });

        expect(mismatches).toEqual([]);
        expect(container.querySelector('header > div > p')?.textContent).toBe('12 unread · 214 articles');
        act(() => root?.unmount());
        container.remove();
    });

    // The box below says it all, with its own ways out; a chip pointing at it would be one more thing to read and tab past.
    test('a broken feed has no chip', () => {
        const { container } = renderHeader({ scope: FEED, title: 'Broken', color: 'sky', status: ERROR_STATUS });

        expect(container.querySelector('header > div > p')?.textContent ?? '').not.toContain('Can’t reach');
        expect(screen.queryByRole('link', { name: /Can’t reach/ })).toBeNull();
    });

    describe('the line for broken feeds, on All Items', () => {
        const ALL = { scope: { kind: 'all' }, title: 'Front Page', color: 'var(--color-field-lemon)' } as const;

        function seedHealth(changes: Record<string, Subscription['health']>) {
            const subscriptions = SUBSCRIPTION_LIST.subscriptions.map((entry) => {
                const health = changes[entry.id];

                return health ? { ...entry, health } : entry;
            });

            seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal: 12 }, subscriptions: { subscriptions }, preferences: PREFERENCES });
        }

        test('one broken feed: the line names it and leads to its page', () => {
            seedHealth({ 's-ux': 'dead', 's-misc': 'stale' });
            renderHeader(ALL);

            const line = screen.getByRole('link', { name: '1 feed needs attention' });

            expect(line.getAttribute('href')).toBe(readerFeedHref('f-ux'));
            expect(line.querySelector('svg.lucide-soft-diamond')?.getAttribute('aria-hidden')).toBe('true');
        });

        test('several broken feeds: the line leads to them in Settings', () => {
            seedHealth({ 's-css': 'error', 's-ux': 'dead', 's-misc': 'error' });
            renderHeader(ALL);

            expect(screen.getByRole('link', { name: '3 feeds need attention' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&status=attention');
        });

        test('no broken feeds, no line', () => {
            seedHealth({ 's-misc': 'stale' });

            const { container } = renderHeader(ALL);

            expect(container.textContent).not.toContain('need');
        });

        test('a category page has no line, even with a broken feed in it', () => {
            seedHealth({ 's-css': 'dead' });

            const { container } = renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });

            expect(container.textContent).not.toContain('need');
        });
    });

    test('after a refresh that failed, the line says from when, in the total\'s place', async () => {
        const props = { scope: { kind: 'all' }, title: 'Front Page', color: 'sky' } as const;
        const failure = { id: 1, from: new Date(2026, 10, 2, 14, 10).toISOString() };

        client.setQueryData(itemCountsQuery.queryKey, COUNTS);

        const { container } = render(<ListRefreshContext value={{ failure, refresh: async () => {} }}>{header(props)}</ListRefreshContext>);

        await act(async () => {});
        expect(container.querySelector('header > div > p')?.textContent).toMatch(/^12 unread · From .*2:10/);
        expect(container.querySelector('header > div > p')?.textContent).not.toContain('articles');
    });

    test('a stale feed ends its counts line with the newest article day, after mount only', async () => {
        // In the article's own year: a date from another one is written with its year.
        setSystemTime(new Date('2026-12-28T12:00:00Z'));
        seedNewest('2026-11-02T12:00:00.000Z');

        const props = { scope: FEED, title: 'Quiet', color: 'sky', status: STALE_STATUS } as const;

        expect(renderToString(header(props))).not.toContain('last new article');

        const { container } = renderHeader(props);

        await act(async () => {});
        expect(container.querySelector('header > div > p')?.textContent).toMatch(/last new article Nov 2$/);
    });

    // Kept together where it fits, but free to wrap at 320px with large text rather than push the page sideways.
    test('the stale ending is one block no wider than the line, never nowrap', async () => {
        seedNewest('2026-11-02T12:00:00.000Z');

        const { container } = renderHeader({ scope: FEED, title: 'Quiet', color: 'sky', status: STALE_STATUS });

        await act(async () => {});

        const ending = found(screen.getByText(/last new article/).closest('span') ?? undefined);

        expect(container.querySelector('.whitespace-nowrap')).toBeNull();
        expect(['inline-block', 'max-w-full'].every((cls) => ending.classList.contains(cls))).toBe(true);
    });

    test('a stale feed with no articles says so, and shows neither ending before the list loads', () => {
        const props = { scope: FEED, title: 'Quiet', color: 'sky', status: STALE_STATUS } as const;
        const { container, unmount } = renderHeader(props);

        expect(container.textContent).not.toContain('no articles yet');
        unmount();
        seedNewest(null);

        render(header(props));
        expect(screen.getByText(/no articles yet$/)).toBeTruthy();
    });

    test('an active feed has neither chip nor stale ending', () => {
        const { container } = renderHeader({ scope: FEED, title: 'Fine', color: 'sky', status: null });

        expect(container.textContent).not.toContain('see below');
        expect(container.textContent).not.toContain('last new article');
    });

    test('the stale line leaves the list query able to reload', async () => {
        const api = stubApi();

        const page = { items: [{ id: 'a1', sortAt: '2026-11-02T12:00:00.000Z' }], nextCursor: null, asOf: '2026-11-03T00:00:00.000Z' };

        api.answer('GET', '/api/items', { body: page }, { body: page });
        api.answer('GET', '/api/items/counts', { body: COUNTS });

        function List() {
            useInfiniteQuery(itemsQuery(FEED, null));

            return null;
        }

        const props = { scope: FEED, title: 'Quiet', color: 'sky', status: STALE_STATUS } as const;

        render(
            <ReaderQueries client={client}>
                <FeedbackProvider>
                    <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
                        <SharedLibrary>
                            <ReadActionsContext value={stubReadActions().actions}>
                                <List />
                                <ListHeader menu={(menu) => <PageMenu scope={props.scope} {...menu} />} RenameField={PageRename} {...props} />
                            </ReadActionsContext>
                        </SharedLibrary>
                    </SidebarStoreProvider>
                </FeedbackProvider>
            </ReaderQueries>,
        );
        await act(async () => {});
        // Re-renders the header alone, then reloads every list as "Mark all as read" does.
        await act(async () => {
            client.setQueryData(CATEGORY_LIST_KEY, { ...CATEGORY_LIST, unreadTotal: 1 });
            await reloadList(client, ITEMS_KEY);
        });

        const state = client.getQueryState(itemsKey(FEED));

        expect(state?.status).toBe('success');
        expect(state?.error).toBeNull();
        api.restore();
    });
});

describe('a page whose menu has no Rename', () => {
    // No shared library in the tree: a guest's header must not reach for the reader's.
    test('draws the header and its menu without the reader library', () => {
        client.setQueryData(itemCountsQuery.queryKey, COUNTS);
        render(
            <ReaderQueries client={client}>
                <FeedbackProvider>
                    <ReadActionsContext value={stubReadActions().actions}>
                        <LayoutActionsContext value={{ setPageLayout: async () => true }}>
                            <ListHeader scope={{ kind: 'all' }} title="Front Page" color="var(--color-field-lemon)" menu={({ title }) => <button type="button">Menu for {title}</button>} />
                        </LayoutActionsContext>
                    </ReadActionsContext>
                </FeedbackProvider>
            </ReaderQueries>,
        );

        expect(screen.getByRole('heading', { level: 1, name: 'Front Page' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Menu for Front Page' })).toBeTruthy();
    });
});

describe('renaming the page in place', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
        document.title = 'Frontpage';
    });

    afterEach(() => api.restore());

    function startRename(title: string) {
        act(() => screen.getByRole('button', { name: `Actions for ${title}` }).click());
        act(() => screen.getByRole('menuitem', { name: 'Rename' }).click());

        return screen.getByRole<HTMLInputElement>('textbox', { name: `Rename ${title}` });
    }

    async function submit(field: HTMLInputElement, name: string) {
        fireEvent.change(field, { target: { value: name } });
        await act(async () => fireEvent.submit(found(field.closest('form') ?? undefined)));
    }

    test('Rename in the ⋯ menu turns the title into a focused field holding the name', () => {
        renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });

        const field = startRename('Design');

        expect(field.value).toBe('Design');
        expect(document.activeElement === field).toBe(true);
    });

    test('Escape puts the title back and focuses ⋯', () => {
        renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });
        fireEvent.keyDown(startRename('Design'), { key: 'Escape' });

        expect(screen.queryByRole('textbox')).toBeNull();
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Design');
        expect(document.activeElement === screen.getByRole('button', { name: 'Actions for Design' })).toBe(true);
        expect(api.requests.some((request) => request.method === 'PATCH')).toBe(false);
    });

    test('Enter with a new name renames the title, the sidebar\'s list and the tab, and focuses the title', async () => {
        api.answer('PATCH', '/api/categories/design', { body: { category: { ...CATEGORY_LIST.categories[0], name: 'Craft' } } });
        renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });
        await submit(startRename('Design'), 'Craft');
        await waitFor(() => expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({ name: 'Craft' }));

        const heading = screen.getByRole('heading', { level: 1 });

        expect(heading.textContent).toBe('Craft');
        expect(client.getQueryData(categoriesQuery.queryKey)?.categories.find((category) => category.id === 'design')?.name).toBe('Craft');
        expect(document.title).toBe('Craft · Frontpage');
        expect(document.activeElement === heading).toBe(true);
    });

    test('a feed page saves its own title', async () => {
        api.answer('PATCH', '/api/subscriptions/s-css', { body: { subscription: { ...SUBSCRIPTION_LIST.subscriptions[0], title: 'Tricks', customTitle: 'Tricks' } } });
        renderHeader({ scope: { kind: 'feed', id: 'f-css', slug: 'f-css' }, title: 'CSS-Tricks', color: 'sky' });
        await submit(startRename('CSS-Tricks'), 'Tricks');
        await waitFor(() => expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({ customTitle: 'Tricks' }));

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tricks');
        expect(client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.find((entry) => entry.feedId === 'f-css')?.title).toBe('Tricks');
    });

    test('a name the server refuses brings the field back, with what was typed and why', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 409, body: { error: { code: 'category_name_taken', message: '', retryable: false } } });
        renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });
        await submit(startRename('Design'), 'Craft');

        const field = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Rename Design' });

        expect(field.value).toBe('Craft');
        expect(screen.getByRole('alert').textContent).toBe('You already have a category called that.');
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Design');
    });

    test('a name already taken, in any case, keeps the typed text and says so', async () => {
        renderHeader({ scope: { kind: 'category', id: 'film', slug: 'film' }, title: 'Film', color: 'sky' }, { ...COUNTS, categories: [{ categoryId: 'film', items: 2, unread: 0 }] });

        const field = startRename('Film');

        await submit(field, 'DESIGN');

        expect(field.isConnected).toBe(true);
        expect(field.value).toBe('DESIGN');
        expect(screen.getByRole('alert').textContent).toBe('You already have a category called that.');
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(api.requests.some((request) => request.method === 'PATCH')).toBe(false);
    });
});

describe('the page\'s layout in ⋯', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
    });

    afterEach(() => api.restore());

    function patches() {
        return api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }));
    }

    async function pick(title: string, layout: string) {
        act(() => screen.getByRole('button', { name: `Actions for ${title}` }).click());
        await act(async () => {
            // Inline in ⋯; the one the page follows adds "from <parent>".
            screen.getByRole('menuitemradio', { name: new RegExp(`^${layout}`) }).click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }

    test('picking the layout a page already takes from All Items makes it the page\'s own', async () => {
        api.answer('PATCH', '/api/categories/design', {});
        renderHeader({ scope: { kind: 'category', id: 'design', slug: 'design' }, title: 'Design', color: 'sky' });
        await pick('Design', 'List');

        expect(patches()).toEqual([{ path: '/api/categories/design', body: { layout: 'list' } }]);
    });

    test('a page the reader\'s lists don\'t hold has no Layout to set', () => {
        renderHeader({ scope: { kind: 'feed', id: 'f-gone', slug: 'f-gone' }, title: 'Gone', color: 'sky' });

        // With no layout and no row actions, there's no ⋯ at all.
        expect(screen.queryByRole('button', { name: 'Actions for Gone' })).toBeNull();
        expect(screen.queryAllByRole('menuitemradio')).toHaveLength(0);
    });
});
