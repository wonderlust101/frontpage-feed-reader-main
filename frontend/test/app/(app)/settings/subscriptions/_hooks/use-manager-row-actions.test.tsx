// A row's ⋯ sets its page's layout as the reader's page menu does (shown at once, put back if the save fails, parent's
// again on request), and a broken feed's ⋯ leads with its fix.

import '../../../../../helpers/popover';
import { search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { ReaderSession } from '../../../../../../src/app/(app)/_components/reader-session';
import { SubscriptionsManager } from '../../../../../../src/app/(app)/settings/subscriptions/_components/subscriptions-manager';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SharedLibrary, SUBSCRIPTION_LIST } from '../../../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
    mock.restore();
});

function open(view: 'feeds' | 'all', subscriptions = SUBSCRIPTION_LIST) {
    search.params = new URLSearchParams({ view });
    render(
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SharedLibrary>
                    <SubscriptionsManager />
                </SharedLibrary>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

function pick(menu: string, choice: string) {
    act(() => screen.getByRole('button', { name: menu }).click());
    act(() => screen.getByRole('menuitemradio', { name: choice }).click());
}

function layoutOf(key: string): HTMLElement {
    return document.querySelector<HTMLElement>(`[data-row-key="${key}"] .lib-layout`)!;
}

describe("a row's Layout", () => {
    test('a feed\'s pick saves and shows in its row, in ink', async () => {
        open('feeds');
        api.answer('PATCH', '/api/subscriptions/s-css', {});
        expect(layoutOf('feed:s-css').title).toBe('List, from Design');

        pick('Actions for CSS-Tricks', 'Cards');

        await waitFor(() => expect(api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }))).toEqual([{ path: '/api/subscriptions/s-css', body: { layout: 'cards' } }]));
        expect([layoutOf('feed:s-css').textContent, layoutOf('feed:s-css').hasAttribute('data-own')]).toEqual(['Cards layout', true]);
    });

    // The toast's words are the layout hook's own (its tests check them); here, the row shows the pick, then the old one.
    test('a failed save puts the old layout back', async () => {
        open('feeds');
        api.answer('PATCH', '/api/subscriptions/s-css', { held: true, networkError: true });

        pick('Actions for CSS-Tricks', 'Cards');

        await waitFor(() => expect(layoutOf('feed:s-css').textContent).toBe('Cards layout'));
        await act(async () => api.release());
        await waitFor(() => expect(layoutOf('feed:s-css').title).toBe('List, from Design'));
    });

    test('a feed with its own layout can follow its category again', async () => {
        open('feeds', { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((feed) => (feed.id === 's-css' ? { ...feed, layout: 'media' as const } : feed)) });
        api.answer('PATCH', '/api/subscriptions/s-css', {});

        pick('Actions for CSS-Tricks', 'Same as Design (List)');

        await waitFor(() => expect(layoutOf('feed:s-css').title).toBe('List, from Design'));
    });

    test("a category's pick saves to the category", async () => {
        open('all');
        api.answer('PATCH', '/api/categories/design', {});

        pick('Actions for Design', 'Media');

        await waitFor(() => expect(api.requests.some((request) => request.method === 'PATCH' && request.path === '/api/categories/design')).toBe(true));
        expect(layoutOf('category:design').textContent).toBe('Media layout');
    });

    test("Uncategorized's pick saves to the preferences", async () => {
        open('all');
        api.answer('PATCH', '/api/preferences', {});

        pick('Actions for Uncategorized', 'Cards');

        await waitFor(() => expect(api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }))).toEqual([{ path: '/api/preferences', body: { uncategorizedLayout: 'cards' } }]));
        expect(layoutOf('uncategorized').textContent).toBe('Cards layout');
    });
});

describe("a broken feed's ⋯", () => {
    const BROKEN = SUBSCRIPTION_LIST.subscriptions.map((feed) =>
        feed.id === 's-css' ? { ...feed, health: 'error' as const, lastError: { code: 'http_5xx' as const, message: 'm', upstreamStatus: 500, retryable: true } } : feed,
    );

    test('leads with Retry, which retries the feed', async () => {
        open('feeds', { subscriptions: BROKEN });
        api.answer('POST', '/api/subscriptions/s-css/retry', { body: { subscription: SUBSCRIPTION_LIST.subscriptions.find((feed) => feed.id === 's-css') } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        act(() => screen.getByRole('button', { name: 'Actions for CSS-Tricks' }).click());

        const [first] = screen.getAllByRole('menuitem');

        expect(first?.textContent).toContain('Check Again');
        act(() => first?.click());
        await waitFor(() => expect(api.requests.some((request) => request.method === 'POST' && request.path === '/api/subscriptions/s-css/retry')).toBe(true));
    });

    // The row's tooltip says why too, but touch and keyboard never see a tooltip.
    test('its first fix says why the feed broke, in its problem box\'s words', () => {
        open('feeds', { subscriptions: BROKEN });
        act(() => screen.getByRole('button', { name: 'Actions for CSS-Tricks' }).click());

        const [first] = screen.getAllByRole('menuitem');

        expect(first?.getAttribute('aria-label')).toBe('Check Again');
        expect(first?.textContent).toContain('The site has a problem, so it couldn’t send its feed.');
    });

    test("ends its fixes with See what's wrong, the feed's page with its problem box", () => {
        open('feeds', { subscriptions: BROKEN });
        act(() => screen.getByRole('button', { name: 'Actions for CSS-Tricks' }).click());

        expect(screen.getByRole('menuitem', { name: 'See What’s Wrong' }).getAttribute('href')).toBe('/feed/f-css');
    });

    test("a working feed's ⋯ has no Check Again", () => {
        open('feeds');
        act(() => screen.getByRole('button', { name: 'Actions for CSS-Tricks' }).click());

        expect(screen.queryByRole('menuitem', { name: 'Check Again' }) === null).toBe(true);
    });
});
