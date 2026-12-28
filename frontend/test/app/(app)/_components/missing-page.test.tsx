// MissingPage: a link inside the app that leads nowhere says what isn't here and why, with a way on, the search and something
// to read; and the category and feed addresses that use it.

import { withDom } from '../../../helpers/dom';
import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ComponentType, ReactNode } from 'react';
import { MissingPage } from '../../../../src/app/(app)/_components/missing-page';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, ReaderQueries, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const { default: CategoryNotFound } = await import('../../../../src/app/(app)/category/[slug]/not-found');
const { default: FeedNotFound } = await import('../../../../src/app/(app)/feed/[slug]/not-found');

let api: ApiStub;
let client: QueryClient;

function summary(shortId: string, title: string): ItemSummary {
    const sortAt = new Date().toISOString();

    return {
        id: `id-${shortId}`, shortId, title, url: `https://example.test/${shortId}`, author: null, summary: '', imageUrl: null, publishedAt: sortAt, sortAt,
        firstSeenAt: sortAt, hasFullContent: true, isLinkOnly: false, discussionUrl: null, isRead: false,
        feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active' },
    } as ItemSummary;
}

const NEWEST: ItemListResponse = { items: [summary('n1', 'Newest one'), summary('n2', 'Newest two')], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
    // Each render reads All Items' newest.
    api.answer('GET', '/api/items', { body: NEWEST }, { body: NEWEST }, { body: NEWEST });
});

afterEach(() => {
    api.restore();
    client.clear();
});

// The newest rows step through the reader's nav store, which the shell provides.
const AsReader = ({ children }: { children: ReactNode }) => (
    <ReaderQueries client={client}>
        <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
    </ReaderQueries>
);

describe('MissingPage', () => {
    test("says what isn't here and why, with the way on, the search, and the list's three newest articles", async () => {
        const { container } = render(<MissingPage kind="feed" />, { wrapper: AsReader });

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This Feed Isn’t Here');
        expect(screen.getByText('Missing')).toBeTruthy();
        expect(screen.getByText('The link may be old, or a typo snuck in.')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Go to Front Page' }).getAttribute('href')).toBe('/all');
        expect(await screen.findByText('Newest on Front Page')).toBeTruthy();
        expect(screen.getByRole('link', { name: /Newest one/ }).getAttribute('href')).toBe('/all/n1');
        // The outline and its stickers are decoration.
        expect(container.querySelector('svg')?.closest('[aria-hidden="true"]')).toBeTruthy();
    });

    test('leads to the list it is told', () => {
        render(<MissingPage kind="article" scope={{ kind: 'category', id: 'design', slug: 'design' }} />, { wrapper: AsReader });

        expect(screen.getByRole('link', { name: 'Go to Design' }).getAttribute('href')).toBe('/category/design');
        expect(screen.getByText('It may be older than 30 days, or its feed let it go.')).toBeTruthy();
    });

    test("Search Instead presses the header's search", () => {
        const search = document.body.appendChild(Object.assign(document.createElement('button'), { id: 'shell-search' }));
        const open = mock(() => {});

        search.addEventListener('click', open);
        render(<MissingPage kind="feed" />, { wrapper: AsReader });
        fireEvent.click(screen.getByRole('button', { name: 'Search Instead' }));
        search.remove();

        expect(open).toHaveBeenCalledTimes(1);
    });

    test('a guest reads the same words', () => {
        api.answer('GET', /\/api\/guest\/items/, { body: NEWEST });
        render(
            <QueryClientProvider client={client}>
                <LibrarySourceContext value={GUEST_SOURCE}>
                    <ReaderNavStoreProvider>
                        <MissingPage kind="category" />
                    </ReaderNavStoreProvider>
                </LibrarySourceContext>
            </QueryClientProvider>,
        );

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This Category Isn’t Here');
        expect(screen.getByText('The link may be old, or a typo snuck in.')).toBeTruthy();
    });
});

test.each([
    ['a category', CategoryNotFound, 'This Category Isn’t Here'],
    ['a feed', FeedNotFound, 'This Feed Isn’t Here'],
] as [string, ComponentType, string][])('%s address that leads nowhere uses it', (_, Page, title) => {
    render(<Page />, { wrapper: AsReader });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
});
