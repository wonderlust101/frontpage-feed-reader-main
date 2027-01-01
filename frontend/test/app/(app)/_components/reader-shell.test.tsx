// The signed-in shell around Discover (two tabs, no sidebar, Settings' way back to it) and the welcome (nothing at all), and
// the layout it hands a new reader's pages: the server's HTML has it, skeleton included, and the browser's first render agrees.

import { navigations, path, trackNavigations } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { PageLayout, Preferences } from '@frontpage/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ReaderListPage } from '../../../../src/app/(app)/_components/reader-list-page';
import { ReaderShell } from '../../../../src/app/(app)/_components/reader-shell';
import { DAY_OPTIONS_COOKIE, parseDayOptions } from '../../../../src/features/items/day-options';
import { readerDayOptions } from '../../../../src/features/items/day-groups';
import { closeReaderPages } from '../../../../src/features/auth/signed-out-here';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    api.answer('GET', /^\/api\//, ...Array.from({ length: 5 }, () => ({ held: true })));
});

afterEach(() => {
    path.name = '/all';
    api.restore();
});

const LISTS = Promise.resolve({ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES, sidebarSort: 'yours' as const, readerKey: 'r1', readerName: 'Bob', verifyFor: null, startLayout: 'list' as const, days: null });

// Answers a way to open another page in the same shell.
async function openShell(pathname: string) {
    const shell = () => (
        <ReaderShell lists={LISTS} account={null}>
            <h1>Page</h1>
        </ReaderShell>
    );

    path.name = pathname;

    const { rerender } = await act(async () => render(shell()));

    return (next: string) => {
        path.name = next;
        act(() => rerender(shell()));
    };
}

function sidebar() {
    return screen.queryByRole('complementary', { name: 'Sidebar' });
}

describe('ReaderShell on Discover', () => {
    test('has both tabs, and no sidebar until the front page is open', async () => {
        const open = await openShell('/discover');
        const tabs = within(screen.getByRole('navigation', { name: 'Sections' }));

        expect(tabs.getAllByRole('link').map((tab) => tab.textContent)).toEqual(['Front Page', 'Discover']);
        expect(tabs.getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('true');
        expect(sidebar()).toBeNull();

        open('/all');

        expect(tabs.getByRole('link', { name: 'Front Page' }).getAttribute('aria-current')).toBe('true');
        expect(sidebar()).not.toBeNull();
    });

    // Its list of categories is the page's own, so the content starts after it.
    test('Skip to Content passes its list of categories; elsewhere it leads to the page', async () => {
        const open = await openShell('/discover');
        const skip = () => screen.getByRole('link', { name: 'Skip to Content' }).getAttribute('href');

        expect(skip()).toBe('#discover-content');
        open('/discover/nasa/x7Kp2mQa');
        expect(skip()).toBe('#main');
        open('/all');
        expect(skip()).toBe('#main');
    });

    test('Settings opened from it leads back to it', async () => {
        const open = await openShell('/discover');

        open('/settings');

        expect(within(sidebar()!).getAllByRole('link', { name: 'Back to Discover' })[0]?.getAttribute('href')).toBe('/discover');
    });
});

describe('ReaderShell after another reader’s page', () => {
    afterEach(() => {
        sessionStorage.clear();
    });

    test('says who is signed in, once', async () => {
        sessionStorage.setItem('frontpage-left-reader', 'ada');
        await openShell('/all');

        expect(document.querySelector('.toast')?.textContent).toContain('Signed in as Bob');
        expect(document.querySelector('.toast')?.textContent).toContain('This tab was showing another account.');
        expect(sessionStorage.getItem('frontpage-left-reader')).toBeNull();
    });

    test.each([['the same reader’s', 'r1'], ['nobody’s', null]])('after %s, it says nothing', async (_whose, left) => {
        if (left)
            sessionStorage.setItem('frontpage-left-reader', left);

        await openShell('/all');

        expect(document.querySelector('.toast')).toBeNull();
    });
});

describe('ReaderShell once the reader signed out without a connection', () => {
    const setOnline = (value: boolean) => Object.defineProperty(navigator, 'onLine', { value, configurable: true });

    beforeEach(() => {
        trackNavigations();
        setOnline(false);
    });

    afterEach(() => {
        act(() => closeReaderPages(false));
        Reflect.deleteProperty(navigator, 'onLine');
        document.cookie = 'frontpage-page-key=; path=/';
        document.title = '';
    });

    test('nothing of theirs is left: not the page, the sidebar or its title; the focus is on what happened', async () => {
        document.title = 'A private article · Frontpage';
        await openShell('/all');
        act(() => closeReaderPages());

        const heading = screen.getByRole('heading', { level: 1 });

        expect(heading.textContent).toBe('You’re Signed Out');
        expect(document.activeElement === heading).toBe(true);
        expect(screen.queryByText('Page')).toBeNull();
        expect(sidebar()).toBeNull();
        expect(document.title).toBe('You’re Signed Out · Frontpage');
    });

    test('it stays closed on every page of theirs, the welcome included', async () => {
        const open = await openShell('/all');

        act(() => closeReaderPages());

        for (const page of ['/settings', '/welcome', '/feed/nasa']) {
            open(page);
            expect([page, screen.queryByText('Page') === null]).toEqual([page, true]);
        }
    });

    const signOuts = () => api.requests.filter(({ path }) => path === '/api/auth/sign-out').length;

    async function comeOnline() {
        setOnline(true);
        await act(async () => window.dispatchEvent(new Event('online')));
    }

    test('it says where it leads and offers nothing to press; back online the server ends the session, and the landing page loads', async () => {
        await openShell('/all');
        act(() => closeReaderPages());

        expect(screen.getByRole('status').textContent).toBe('When you’re back online, we’ll take you to the home page.');
        expect(screen.queryByRole('button')).toBeNull();
        expect(navigations).toEqual([]);

        api.answer('POST', '/api/auth/sign-out', { body: { success: true } });
        await comeOnline();

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(signOuts()).toBe(1);
    });

    // Another tab signed out with a connection.
    test('online already, it does so at once, also when the server fails', async () => {
        setOnline(true);
        await openShell('/all');
        api.answer('POST', '/api/auth/sign-out', { status: 500 });
        await act(async () => closeReaderPages());

        await waitFor(() => expect(navigations).toEqual(['/']));
    });

    // A browser counts a Wi-Fi that leads nowhere as online: the landing page would be its own error page.
    test('with no answer it stays, with a button for the way on', async () => {
        setOnline(true);
        await openShell('/all');
        api.answer('POST', '/api/auth/sign-out', { networkError: true });
        await act(async () => closeReaderPages());

        const button = await screen.findByRole('button', { name: 'Back to the Home Page' });

        expect(navigations).toEqual([]);
        fireEvent.click(button);
        expect(navigations).toEqual(['/']);
    });

    test('a session that somebody has started since, in another tab, is left alone', async () => {
        await openShell('/all');
        act(() => closeReaderPages());
        document.cookie = 'frontpage-page-key=new; path=/';
        await comeOnline();

        await waitFor(() => expect(navigations).toEqual(['/']));
        expect(signOuts()).toBe(0);
    });

    test('the browser’s Back to it leads to the landing page again', async () => {
        await openShell('/all');
        act(() => closeReaderPages());
        api.answer('POST', '/api/auth/sign-out', { body: { success: true } }, { body: { success: true } });
        await comeOnline();
        await waitFor(() => expect(navigations).toEqual(['/']));

        await act(async () => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })));
        await waitFor(() => expect(navigations).toEqual(['/', '/']));
    });
});

describe('ReaderShell’s search', () => {
    test('a Discover feed chosen there goes to its card, follows nothing, and leaves the focus to Discover', async () => {
        api.restore();
        api = stubApi();
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [{ id: 'f-nasa', title: 'NASA', slug: 'nasa', categoryId: 'science', siteUrl: null, iconUrl: null, description: '', isFailing: false }] } });
        api.answer('GET', /^\/api\/(?!guest)/, ...Array.from({ length: 5 }, () => ({ held: true })));
        await openShell('/all');

        const frames = spyOn(window, 'requestAnimationFrame');

        act(() => void fireEvent.keyDown(window, { key: 'k', ctrlKey: true }));

        const field = screen.getByRole('combobox', { name: 'Search and Jump' });

        await act(async () => void fireEvent.change(field, { target: { value: 'nasa' } }));
        await screen.findByRole('group', { name: 'On Discover' });
        frames.mockClear();
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(navigations.at(-1)).toBe('/discover?feed=nasa');
        // No wait for a heading: it would take the focus from the card's Follow.
        expect(frames).not.toHaveBeenCalled();
        expect(api.requests.filter((request) => request.method !== 'GET')).toEqual([]);
        frames.mockRestore();
    });
});

const NOTHING_PICKED: Preferences = { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] };

// Settled, as React marks a promise it has read, so it is taken at once. Without a first page the browser asks for the
// articles, and the skeleton shows meanwhile.
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

const FRONT_PAGE = <ReaderListPage scope={{ kind: 'all' }} title="Front Page" color="red" firstPage={settled(null)} unreadOnly={false} />;

function settledShell(startLayout: PageLayout, preferences: Preferences, page = FRONT_PAGE) {
    const lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: { preferences }, sidebarSort: 'yours' as const, readerKey: 'r1', readerName: 'Bob', verifyFor: null, startLayout, days: null };

    return (
        <ReaderShell lists={settled(lists)} account={null}>
            {page}
        </ReaderShell>
    );
}

function skeletonLayout(host: HTMLElement) {
    return host.querySelector<HTMLElement>('[role="status"][data-layout]')?.dataset.layout;
}

function switcherLayout(host: HTMLElement) {
    return host.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.dataset.layout;
}

describe('ReaderShell’s clock', () => {
    test('tells the server the reader’s zone for the next page', async () => {
        document.cookie = `${DAY_OPTIONS_COOKIE}=; max-age=0; path=/`;

        await openShell('/welcome');

        const value = document.cookie.split('; ').find((pair) => pair.startsWith(`${DAY_OPTIONS_COOKIE}=`))?.slice(DAY_OPTIONS_COOKIE.length + 1);

        expect(parseDayOptions(value)).toEqual(readerDayOptions());
    });
});

describe('ReaderShell’s requests', () => {
    test('name its reader from the first on', async () => {
        path.name = '/all';
        await act(async () => render(settledShell('list', NOTHING_PICKED)));

        expect(api.requests.map((request) => request.path)).toContain('/api/items');
        expect(api.queries.map((query) => new URLSearchParams(query).get('reader'))).toEqual(api.queries.map(() => 'r1'));
    });
});

describe('ReaderShell on the welcome', () => {
    test('draws no header, sidebar, search or <main> of its own around it', () => {
        path.name = '/welcome';

        const host = document.createElement('div');

        host.innerHTML = renderToString(settledShell('list', NOTHING_PICKED, <main>The welcome</main>));

        expect(host.innerHTML).toBe('<main>The welcome</main>');
    });
});

describe('ReaderShell’s first layout', () => {
    let errors: Mock<typeof console.error>;

    beforeEach(() => {
        // Silent, as React also reports the dialogs' autofocus here, which happy-dom reads otherwise.
        errors = spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        errors.mockRestore();
        document.body.replaceChildren();
    });

    test.each<[string, PageLayout, Preferences, PageLayout]>([
        ['nothing picked, on a phone', 'media', NOTHING_PICKED, 'media'],
        ['nothing picked, on a computer', 'list', NOTHING_PICKED, 'list'],
        ['List picked, on a phone', 'media', { ...NOTHING_PICKED, isLayoutPicked: true }, 'list'],
    ])('%s: the server and the browser draw the same layout first', async (_case, startLayout, preferences, layout) => {
        const host = document.createElement('div');
        const mismatches: unknown[] = [];

        document.body.append(host);
        host.innerHTML = renderToString(settledShell(startLayout, preferences));

        expect(skeletonLayout(host)).toBe(layout);
        expect(switcherLayout(host)).toBe(layout);

        const page = settledShell(startLayout, preferences);
        const root = await act(async () => hydrateRoot(host, page, { onRecoverableError: (error) => mismatches.push(error) }));

        expect(skeletonLayout(host)).toBe(layout);
        expect(switcherLayout(host)).toBe(layout);
        expect(mismatches).toEqual([]);
        expect(errors.mock.calls.join(' ')).not.toMatch(/data-layout|aria-checked/);

        await act(async () => root.unmount());
    });
});
