// Settings opened on a link with ?feed=<subscription id>: that feed's row is highlighted (not selected) and its "⋯"
// focused, the URL is cleaned, and the highlight goes once the reader moves on. Rename from a row's ⋯ saves in place.

import '../../../../../helpers/popover';
import { followAddress, navigations, replacements, search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { Activity } from 'react';
import type { CategoryListResponse, PageLayout, PreferencesResponse, SubscriptionListResponse } from '@frontpage/shared';
import { ReaderSession } from '../../../../../../src/app/(app)/_components/reader-session';
import { StartLayoutContext } from '../../../../../../src/app/(app)/_lib/resolve-layout';
import { SubscriptionsManager } from '../../../../../../src/app/(app)/settings/subscriptions/_components/subscriptions-manager';
import { ManagerSkeleton } from '../../../../../../src/app/(app)/settings/subscriptions/_components/manager-skeleton';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { setMedia } from '../../../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, SharedLibrary, subscription, SUBSCRIPTION_LIST } from '../../../../../helpers/reader';

withDom();

const CLEAN_URL = '/settings/subscriptions?view=feeds';

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
    mock.restore();
});

interface Lists { categories: CategoryListResponse | null; subscriptions: SubscriptionListResponse | null; preferences: PreferencesResponse | null }

// `startLayout`: what a new reader's front page starts with on this device.
function open(feed: string, lists: Lists, extra: Record<string, string> = {}, startLayout: PageLayout = 'list') {
    search.params = new URLSearchParams({ view: 'feeds', ...(feed ? { feed } : {}), ...extra });

    // A new tree each time, so a rerender after the URL changes renders again.
    const tree = () => (
        <ReaderSession lists={lists}>
            <StartLayoutContext value={startLayout}>
                <FeedbackProvider>
                    <SharedLibrary>
                        <main>
                            <SubscriptionsManager />
                        </main>
                    </SharedLibrary>
                </FeedbackProvider>
            </StartLayoutContext>
        </ReaderSession>
    );

    return { ...render(tree()), tree };
}

describe('lists that didn’t load', () => {
    const FAILED = { status: 403, body: { error: 'forbidden' } };

    test('both failed: one card names them, the counts go, and Try Again keeps it there until they are back', async () => {
        api.answer('GET', '/api/categories', FAILED, { held: true, body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', FAILED, { body: SUBSCRIPTION_LIST });
        open('', { categories: null, subscriptions: null, preferences: PREFERENCES });

        await screen.findByRole('heading', { name: 'Your Feeds and Categories Didn’t Show Up' });
        // Not an empty library: its ways to add something stay.
        expect(screen.getByRole('button', { name: 'Add Feed' }).closest('[hidden]')).toBeNull();
        expect(screen.getByRole('button', { name: 'New Category' }).closest('[hidden]')).toBeNull();
        expect(screen.getAllByRole('listitem').map((part) => part.textContent)).toEqual(['Feeds Didn’t Load', 'Categories Didn’t Load']);
        expect(screen.getByRole('link', { name: 'Feeds' })).toBeTruthy();
        expect(screen.queryByText(/Nothing to Manage/)).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
        expect((await screen.findByRole('button', { name: 'Trying…' })).getAttribute('aria-busy')).toBe('true');

        api.release();
        await screen.findByRole('checkbox', { name: 'Select CSS-Tricks' });
        expect(screen.queryByRole('heading', { name: /Didn’t Show Up/ })).toBeNull();
    });

    test('only the feeds failed: they are named, and no category claims to hold none', async () => {
        api.answer('GET', '/api/subscriptions', FAILED);
        open('', { categories: CATEGORY_LIST, subscriptions: null, preferences: PREFERENCES }, { view: 'categories' });

        await screen.findByRole('heading', { name: 'Your Feeds Didn’t Show Up' });
        expect(screen.queryByText(/0 feeds/)).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
    });
});

// Next keeps the page while the reader is elsewhere.
describe('back on the page', () => {
    const lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };
    const box = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search feeds and categories' });

    const ticked = () => screen.getAllByRole<HTMLInputElement>('checkbox').filter((row) => row.checked);

    // Leaves with a feed ticked and a search typed, and comes back to `address`.
    function leaveAndReturn(address: Record<string, string>) {
        search.params = new URLSearchParams({ view: 'feeds' });

        const page = (mode: 'visible' | 'hidden') => (
            <Activity mode={mode}>
                <ReaderSession lists={lists}>
                    <StartLayoutContext value="list">
                        <FeedbackProvider><SharedLibrary><SubscriptionsManager /></SharedLibrary></FeedbackProvider>
                    </StartLayoutContext>
                </ReaderSession>
            </Activity>
        );
        const { rerender } = render(page('visible'));

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));
        fireEvent.change(box(), { target: { value: 'css' } });
        // The next page's address, which the hidden page sees too.
        search.params = new URLSearchParams();
        rerender(page('hidden'));
        search.params = new URLSearchParams(address);
        rerender(page('visible'));
    }

    test('their search and their ticks are still there', () => {
        leaveAndReturn({ view: 'feeds' });

        expect(box().value).toBe('css');
        expect(ticked()).toHaveLength(1);
    });

    // A search could hide the rows it is about, and a tick out of sight would be moved or unsubscribed with them.
    test.each([
        ['a filter', { view: 'feeds', status: 'attention' }],
        ['Move Feeds Here', { view: 'feeds', into: 'design' }],
    ])('a link to other rows (%s) starts the page anew', async (_, address) => {
        leaveAndReturn(address);

        await waitFor(() => expect(box().value).toBe(''));
        expect(screen.queryByRole('button', { name: 'Clear the Selection' })).toBeNull();
    });
});

describe('?feed=', () => {
    test('highlights and focuses that feed, without selecting it, then drops feed from the URL', async () => {
        const scroll = spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
        const { container } = open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        const row = await arrivedRow('s-ux');

        await waitFor(() => expect(document.activeElement).toBe(trigger(row)));
        expect(scroll).toHaveBeenCalledWith({ block: 'center' });
        expect(screen.getAllByRole<HTMLInputElement>('checkbox').filter((box) => box.checked)).toEqual([]);
        expect(container.querySelector('[data-selecting]')!.getAttribute('data-selecting')).toBe('false');
        expect(screen.getByRole('searchbox', { name: 'Search feeds and categories' }).closest('.md\\:invisible')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Clear the Selection' })).toBeNull();
        expect(screen.getByText('Showing UX Collective in Settings')).toBeTruthy();
        // In place of this address: Back leaves Settings, not to the same page with the feed marked again.
        expect(replacements).toEqual([CLEAN_URL]);
        // The URL clean-up doesn't take the highlight away.
        expect(row.hasAttribute('data-arrived')).toBe(true);
    });

    test('an unknown id highlights nothing and still cleans the URL', async () => {
        const { container } = open('nope', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        await screen.findByRole('checkbox', { name: 'Select CSS-Tricks' });
        await waitFor(() => expect(navigations).toEqual([CLEAN_URL]));
        expect(container.querySelector('[data-arrived]')).toBeNull();
    });

    test('waits while the lists load, then highlights', async () => {
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });
        // The rows' layouts read the preferences too.
        api.answer('GET', '/api/preferences', { body: PREFERENCES });
        open('s-css', { categories: null, subscriptions: null, preferences: null });

        expect(navigations).toEqual([]);
        await arrivedRow('s-css');
        expect(navigations).toEqual([CLEAN_URL]);
    });

    test('focus leaving the row for another row takes the highlight away', async () => {
        open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        const row = await arrivedRow('s-ux');

        fireEvent.blur(trigger(row), { relatedTarget: trigger(rowOf('s-css')) });
        await waitFor(() => expect(row.hasAttribute('data-arrived')).toBe(false));
    });

    test('focus leaving the window takes the highlight away', async () => {
        open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        const row = await arrivedRow('s-ux');

        fireEvent.blur(trigger(row), { relatedTarget: null });
        await waitFor(() => expect(row.hasAttribute('data-arrived')).toBe(false));
    });

    test('focus moving within the row keeps the highlight', async () => {
        open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        const row = await arrivedRow('s-ux');

        fireEvent.blur(trigger(row), { relatedTarget: row.querySelector('input[type="checkbox"]') });
        expect(row.hasAttribute('data-arrived')).toBe(true);
    });

    test('ticking a row takes the highlight away', async () => {
        open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        await arrivedRow('s-ux');
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));
        await waitFor(() => expect(document.querySelector('[data-arrived]')).toBeNull());
    });

    test('searching takes the highlight away', async () => {
        open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        await arrivedRow('s-ux');
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search feeds and categories' }), { target: { value: 'x' } });
        await waitFor(() => expect(document.querySelector('[data-arrived]')).toBeNull());
    });

    test('sorting takes the highlight away', async () => {
        open('s-ux', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        await arrivedRow('s-ux');
        fireEvent.change(within(listHead()).getByRole('combobox', { name: 'Sort' }), { target: { value: 'status' } });
        await waitFor(() => expect(document.querySelector('[data-arrived]')).toBeNull());
    });
});

describe('New Category, given up', () => {
    test.each([
        ['Escape', () => fireEvent.keyDown(screen.getByRole('textbox', { name: /name/i }), { key: 'Escape' })],
        ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ])('with %s, the focus is back on its button', async (_, giveUp) => {
        open('', LISTS);
        fireEvent.click(await screen.findByRole('button', { name: 'New Category' }));
        await screen.findByRole('textbox', { name: /name/i });
        giveUp();

        await waitFor(() => expect(document.activeElement === screen.getByRole('button', { name: 'New Category' })).toBe(true));
    });
});

describe('?into=', () => {
    const LISTS = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

    test('a real category shows the note, on a desktop and a phone wording', async () => {
        open('', LISTS, { into: 'design' });

        expect(await screen.findByText('Tick the feeds to move into Design, then use Move To.')).toBeTruthy();
        expect(screen.getByText('Choose Select, tick the feeds to move into Design, then use Move To.')).toBeTruthy();
        expect(navigations).toEqual([]);
    });

    test('an unknown id shows no note', async () => {
        open('', LISTS, { into: 'nope' });

        await screen.findByRole('checkbox', { name: 'Select CSS-Tricks' });
        expect(screen.queryByText(/to move into/)).toBeNull();
    });

    describe('feeds filed into it', () => {
        async function file(leave: () => void) {
            api.answer('PUT', '/api/subscriptions/category', { held: true, status: 204 });
            api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
            open('', LISTS, { into: 'film' });
            fireEvent.click(await screen.findByRole('checkbox', { name: 'Select CSS-Tricks' }));
            act(() => screen.getByRole('button', { name: 'Move To' }).click());
            act(() => screen.getByRole('menuitem', { name: 'Film' }).click());
            await waitFor(() => expect(api.requests.some((request) => request.method === 'PUT')).toBe(true));
            navigations.length = 0;
            leave();
            await act(async () => api.release());
        }

        afterEach(() => history.replaceState(null, '', '/all'));

        test('end the note', async () => {
            await file(() => history.replaceState(null, '', `${CLEAN_URL}&into=film`));

            await waitFor(() => expect(navigations).toEqual([CLEAN_URL]));
        });

        test('leave a reader who has gone on where they are', async () => {
            await file(() => history.replaceState(null, '', '/all'));
            await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

            expect(navigations).toEqual([]);
        });
    });

    test('Clear drops into from the URL and focuses the heading', async () => {
        open('', LISTS, { into: 'design' });
        fireEvent.click(await screen.findByRole('button', { name: 'Clear' }));

        expect(navigations).toEqual([CLEAN_URL]);
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    });

    test('the skeleton keeps the note\'s line only while into is present', () => {
        const { container, rerender } = render(<ManagerSkeleton reservesNote />);

        expect(container.querySelector('[data-note-space]') !== null).toBe(true);
        rerender(<ManagerSkeleton />);
        expect(container.querySelector('[data-note-space]') === null).toBe(true);
    });
});

describe('rename', () => {
    test('Rename in a feed row\'s ⋯ opens its field, and Enter saves the title', async () => {
        api.answer('PATCH', '/api/subscriptions/s-css', { body: { subscription: { ...SUBSCRIPTION_LIST.subscriptions[0], title: 'Tricks', customTitle: 'Tricks' } } });
        open('', { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        await screen.findByRole('checkbox', { name: 'Select CSS-Tricks' });
        act(() => trigger(rowOf('s-css')).click());
        act(() => screen.getByRole('menuitem', { name: 'Rename' }).click());

        const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename CSS-Tricks' });

        fireEvent.change(field, { target: { value: 'Tricks' } });
        await act(async () => fireEvent.submit(field.closest('form')!));
        await waitFor(() => expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({ customTitle: 'Tricks' }));

        expect(screen.queryByRole('textbox', { name: 'Rename CSS-Tricks' })).toBeNull();
        expect(rowOf('s-css').textContent).toContain('Tricks');
    });
});

describe('Move To', () => {
    const LISTS = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };
    const NEWS = { id: 'news', slug: 'news', name: 'News', color: null, position: 2, pinPosition: null, layout: null };

    const tick = (title: string) => fireEvent.click(screen.getByRole('checkbox', { name: `Select ${title}` }));
    const moves = () => api.requests.filter((request) => request.path === '/api/subscriptions/category').map((request) => request.body);
    const bar = () => screen.queryByRole('button', { name: 'Move To' });

    // From the selection bar, or from a feed's own menu, where the categories are one step further.
    function moveTo(choice: string, feed?: string) {
        act(() => screen.getByRole('button', { name: feed ? `Actions for ${feed}` : 'Move To' }).click());

        if (feed)
            act(() => screen.getByRole('menuitem', { name: 'Move to Category' }).click());

        // A feed's own menu marks the category it is in.
        act(() => (screen.queryByRole('menuitem', { name: choice }) ?? screen.getByRole('menuitemradio', { name: choice })).click());
    }

    // The reader filters or sorts: rows that stay aren't drawn again.
    const goTo = (address: string) => act(() => history.replaceState(null, '', address));
    const isTicked = (title: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Select ${title}` }).checked;

    let stopFollowing: () => void;

    async function create() {
        fireEvent.change(await screen.findByRole('textbox', { name: /name/i }), { target: { value: 'News' } });
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Create' })));
    }

    beforeEach(() => {
        api.answer('GET', '/api/categories', ...Array.from({ length: 4 }, () => ({ body: CATEGORY_LIST })));
        api.answer('PUT', '/api/subscriptions/category', ...Array.from({ length: 4 }, () => ({ status: 204 })));
        history.replaceState(null, '', CLEAN_URL);
        stopFollowing = followAddress();
    });

    afterEach(() => {
        stopFollowing();
        history.replaceState(null, '', '/all');
    });

    test('New Category… takes what is ticked as it is made, not as the form opened', async () => {
        api.answer('POST', '/api/categories', { body: { category: NEWS } });
        open('', LISTS);
        tick('CSS-Tricks');
        tick('UX Collective');
        moveTo('New Category…');
        tick('UX Collective');
        await create();

        await waitFor(() => expect(moves()).toEqual([{ ids: ['s-css'], categoryId: 'news' }]));
    });

    test('New Category… from a row’s own menu takes that feed, ticked or not', async () => {
        api.answer('POST', '/api/categories', { body: { category: NEWS } });
        open('', LISTS);
        moveTo('New Category…', 'Misc');
        await create();

        await waitFor(() => expect(moves()).toEqual([{ ids: ['s-misc'], categoryId: 'news' }]));
    });

    test('New Category… unticks what it takes, and nothing else', async () => {
        api.answer('POST', '/api/categories', { body: { category: NEWS } });
        open('', LISTS);
        tick('CSS-Tricks');
        tick('Misc');
        moveTo('New Category…', 'Misc');
        await create();

        await waitFor(() => expect(isTicked('Misc')).toBe(false));
        expect(isTicked('CSS-Tricks')).toBe(true);
    });

    test('a form given up and opened again is another one: the first category leaves it alone', async () => {
        api.answer('POST', '/api/categories', { held: true, body: { category: NEWS } });
        open('', LISTS);
        tick('CSS-Tricks');
        moveTo('New Category…');
        await create();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        fireEvent.click(screen.getByRole('button', { name: 'New Category' }));
        fireEvent.change(await screen.findByRole('textbox', { name: /name/i }), { target: { value: 'Other' } });
        await act(async () => api.release('/api/categories'));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));

        expect(screen.getByRole<HTMLInputElement>('textbox', { name: /name/i }).value).toBe('Other');
        expect([moves(), isTicked('CSS-Tricks')]).toEqual([[], true]);
    });

    test('given up while it is made, a new category takes nothing, and the ticks and the focus stay', async () => {
        api.answer('POST', '/api/categories', { held: true, body: { category: NEWS } });
        open('', LISTS);
        tick('CSS-Tricks');
        moveTo('New Category…');
        await create();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(document.activeElement === screen.getByRole('button', { name: 'New Category' })).toBe(true));
        await act(async () => api.release('/api/categories'));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));

        expect(moves()).toEqual([]);
        expect(isTicked('CSS-Tricks')).toBe(true);
        expect(document.activeElement === screen.getByRole('button', { name: 'New Category' })).toBe(true);
    });

    test.each([
        ['the bar', undefined],
        ['its own menu', 'Misc'],
    ])('a feed moved out of a filtered list by %s isn’t ticked out of sight', async (_, feed) => {
        open('', LISTS);
        tick('Misc');
        goTo(`${CLEAN_URL}&category=uncategorized`);
        moveTo('Film', feed);

        // The bar goes with its last feed, and the focus in it goes to the title.
        await waitFor(() => expect(bar()).toBeNull());
        await waitFor(() => expect(document.activeElement === screen.getByRole('heading', { level: 1 })).toBe(true));
    });

    test('a move to Uncategorized leaves the sort as it is', async () => {
        open('', LISTS);
        goTo(`${CLEAN_URL}&sort=subscribed`);
        moveTo('Uncategorized', 'CSS-Tricks');
        await waitFor(() => expect(moves()).toHaveLength(1));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));

        expect(navigations).toEqual([]);
    });

    test('with no filter, a moved feed is still in the list and stays ticked', async () => {
        open('', LISTS);
        tick('Misc');
        moveTo('Film');
        await waitFor(() => expect(moves()).toHaveLength(1));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));

        expect(isTicked('Misc')).toBe(true);
    });
});

const PHONE = '(width < 40rem)';

const LISTS: Lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

function listHead(): HTMLElement {
    return document.querySelector<HTMLElement>('[data-list-head]')!;
}

function isSelecting(): boolean {
    return document.querySelector('[data-selecting]')?.getAttribute('data-selecting') === 'true';
}

describe('select mode, on every screen size', () => {
    test('boxes stay hidden until Select, which then reads Done', () => {
        open('', LISTS, { view: 'all' });

        expect(isSelecting()).toBe(false);
        // Hidden by the manager's data-selecting on every width, not only on phones.
        expect(screen.getAllByRole('checkbox').every((box) => box.closest('.lib-box') !== null)).toBe(true);
        expect(within(listHead()).queryByRole('checkbox') === null).toBe(true);
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());

        expect(isSelecting()).toBe(true);
        expect(within(listHead()).getByRole('button', { name: 'Done' }) !== null).toBe(true);
    });

    test('Done leaves select mode and clears the selection', () => {
        open('', LISTS, { view: 'all' });
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));
        act(() => within(listHead()).getByRole('button', { name: 'Done' }).click());

        expect(isSelecting()).toBe(false);
        expect(screen.getAllByRole<HTMLInputElement>('checkbox').filter((box) => box.checked).length).toBe(0);
        expect(screen.queryByRole('button', { name: 'Clear the Selection' }) === null).toBe(true);
    });

    test('Escape on a row leaves select mode and clears the selection', () => {
        open('', LISTS, { view: 'all' });
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());

        const box = screen.getByRole('checkbox', { name: 'Select CSS-Tricks' });

        fireEvent.click(box);
        fireEvent.keyDown(box, { key: 'Escape' });

        expect(isSelecting()).toBe(false);
        expect(screen.queryByRole('button', { name: 'Clear the Selection' }) === null).toBe(true);
    });

    // A row ticked by a tap leaves focus outside the manager.
    test('Escape leaves select mode wherever focus is', () => {
        open('', LISTS, { view: 'all' });
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));
        fireEvent.keyDown(document.body, { key: 'Escape' });

        expect(isSelecting()).toBe(false);
    });

    test('Escape in the selection bar, which goes with it, sends focus to the row last picked', async () => {
        open('', LISTS, { view: 'all' });
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));

        // The wider screens' Clear, at the end of the actions (a phone's ends the count's line).
        const clear = screen.getAllByRole('button', { name: 'Clear' }).at(-1)!;

        clear.focus();
        act(() => {
            fireEvent.keyDown(clear, { key: 'Escape' });
        });

        await waitFor(() => expect(rowOf('s-css').contains(document.activeElement)).toBe(true));
    });

    test('Escape inside a row\'s open ⋯ menu is the menu\'s: select mode stays on', () => {
        open('', LISTS, { view: 'all' });
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.keyDown(rowOf('s-css').querySelector<HTMLElement>('[popover]')!, { key: 'Escape' });

        expect(isSelecting()).toBe(true);
    });

    test('switching view drops the selection, so no hidden row stays picked', () => {
        const { rerender, tree } = open('', LISTS, { view: 'all' });

        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select UX Collective' }));
        search.params = new URLSearchParams({ view: 'categories' });
        rerender(tree());

        expect(screen.queryByRole('button', { name: 'Clear the Selection' }) === null).toBe(true);
    });

    test('any way to another view drops the selection: here, a category\'s "2 feeds" link', () => {
        const { rerender, tree } = open('', LISTS, { view: 'categories' });

        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select Design' }));
        expect(screen.getByRole('button', { name: 'Clear the Selection' }) !== null).toBe(true);
        search.params = new URLSearchParams({ view: 'feeds', category: 'design' });
        rerender(tree());

        expect(screen.queryByRole('button', { name: 'Clear the Selection' }) === null).toBe(true);
    });

    test('Done leaves focus on itself (now Select), not on a row far down the list', async () => {
        open('', LISTS, { view: 'all' });
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select Misc' }));

        const done = within(listHead()).getByRole('button', { name: 'Done' });

        done.focus();
        act(() => done.click());
        await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));

        expect(document.activeElement === done).toBe(true);
    });

    test('the list head counts what the view lists', () => {
        open('', LISTS, { view: 'all' });

        expect(listHead().textContent).toContain('3 feeds · 2 categories');
    });

    test('a search says how far it narrowed the list', async () => {
        open('', LISTS, { view: 'all' });
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search feeds and categories' }), { target: { value: 'css' } });

        await waitFor(() => expect(listHead().textContent).toContain('1 of 3 feeds · 1 of 2 categories'));
    });

    test('in Feeds, the list head carries the sort, and picking one puts it in the URL', () => {
        open('', LISTS);

        const sort = within(listHead()).getByRole<HTMLSelectElement>('combobox', { name: 'Sort' });

        expect(sort.selectedOptions[0]?.textContent).toBe('Name A–Z');
        fireEvent.change(sort, { target: { value: 'status' } });
        expect(navigations.at(-1)).toContain('sort=status');
    });
});

describe('phone tools', () => {
    test('one row: a short search, the view\'s name on View and sort, and Select', () => {
        setMedia(PHONE, true);
        open('', LISTS, { view: 'categories' });

        expect(screen.getByRole('searchbox', { name: 'Search feeds and categories' }).getAttribute('placeholder')).toBe('Search');

        const view = screen.getByRole('button', { name: 'Categories: change the view and sort' });

        expect(view.textContent).toBe('Categories');
        fireEvent.click(view);
        expect(screen.getByRole('dialog', { name: 'View and Sort' }) !== null).toBe(true);
        setMedia(PHONE, false);
    });
});

describe('Escape on the select-all box', () => {
    test('focus goes to Select, not the page, as the box hides', () => {
        open('', LISTS);
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());

        const box = within(listHead()).getByRole('checkbox', { name: /Select every feed shown$/ });

        box.focus();
        act(() => {
            fireEvent.keyDown(box, { key: 'Escape' });
        });

        // A Select toggle (the list head's or a phone's), naming what it does now.
        expect(document.activeElement?.matches('[data-select-toggle]')).toBe(true);
        expect(document.activeElement?.querySelector('[aria-hidden="false"]')?.textContent).toBe('Select');
    });
});

describe('the views, on the shared rows', () => {
    test('All: each category\'s tape heading, then its feeds; no folding', () => {
        open('', LISTS, { view: 'all' });

        const design = document.querySelector('[data-row-key="category:design"]')!;

        expect(design.querySelector('.lib-tape')?.textContent).toBe('Design');
        expect(design.textContent).toContain('2 feeds');
        expect(screen.queryByRole('button', { name: /feeds in/ }) === null).toBe(true);
        expect(rowOf('s-css').closest('.lib-group')?.contains(design)).toBe(true);
    });

    test('Categories: a list with an item per category', () => {
        open('', LISTS, { view: 'categories' });

        expect(within(screen.getByRole('list', { name: 'Categories' })).getAllByRole('listitem').length).toBe(2);
    });

    test('Feeds: each row\'s quiet line starts with its category\'s tag', () => {
        open('', LISTS);

        expect(rowOf('s-css').querySelector('.lib-tag')?.textContent).toBe('Design');
        expect(rowOf('s-misc').querySelector('.lib-tag')?.textContent).toBe('Uncategorized');
    });

    test('a feed that follows its category shows the layout muted, named "from Design"', () => {
        open('', LISTS, { view: 'all' });

        expect(rowOf('s-css').querySelector('.lib-layout')?.getAttribute('title')).toBe('List, from Design');
    });

    test('a new reader on a phone: the rows that follow Front Page say Media, as its pages show', () => {
        open('', { ...LISTS, preferences: { preferences: { ...PREFERENCES.preferences, isLayoutPicked: false } } }, { view: 'all' }, 'media');

        expect(rowOf('s-css').querySelector('.lib-layout')?.getAttribute('title')).toBe('Media, from Design');
    });

    test('in select mode, the list head can pick every row shown', () => {
        open('', LISTS);
        act(() => within(listHead()).getByRole('button', { name: 'Select' }).click());
        fireEvent.click(within(listHead()).getByRole('checkbox', { name: /Select every feed shown$/ }));

        expect(screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Select (CSS|UX|Misc)/ }).every((box) => box.checked)).toBe(true);
    });
});

describe('the page frame', () => {
    test('no categories: the sidebar\'s "A clean desk", whose New category opens the form', () => {
        open('', { ...LISTS, categories: { ...CATEGORY_LIST, categories: [] }, subscriptions: { subscriptions: [subscription('s-a', 'f-a', 'Alpha', null)] } }, { view: 'categories' });

        const empty = screen.getByText('A Clean Desk').parentElement!;

        expect(screen.queryByText('No categories yet') === null).toBe(true);
        fireEvent.click(within(empty).getByRole('button', { name: 'New Category' }));
        expect(screen.getByRole('textbox', { name: 'Name' }) !== null).toBe(true);
    });
});

function rowOf(id: string): HTMLElement {
    return document.querySelector<HTMLElement>(`[data-row-key="feed:${id}"]`)!;
}

function trigger(row: HTMLElement): HTMLElement {
    return row.querySelector<HTMLElement>('.row-menu-trigger')!;
}

async function arrivedRow(id: string): Promise<HTMLElement> {
    await waitFor(() => expect(rowOf(id)?.hasAttribute('data-arrived')).toBe(true));

    return rowOf(id);
}
