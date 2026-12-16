// A row's ⋯ sets its page's layout, as the reader's page menu does: the pick saves and shows in the row at once, a
// failed save puts the old layout back, and a page with its own layout can follow its parent again.

import '../../../../../helpers/popover';
import { search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { ReaderSession } from '../../../../../../src/app/user/_components/reader-session';
import { SubscriptionsManager } from '../../../../../../src/app/user/settings/subscriptions/_components/subscriptions-manager';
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
