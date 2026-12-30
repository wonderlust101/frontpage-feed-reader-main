// Under a missing category: the reader's categories four at a time in place of the newest articles, with Shuffle to see
// four others without leaving.

import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, ItemListResponse, ItemSummary } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { PREFERENCES, ReaderQueries, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const { default: CategoryNotFound } = await import('../../../../src/app/(app)/category/[slug]/not-found');

const NAMES = ['Design', 'Film', 'Food', 'Music', 'Science', 'Sport', 'Travel', 'Words'];

function categoryList(names: string[]): CategoryListResponse {
    return {
        categories: names.map((name, position) => ({
            id: name.toLowerCase(), slug: name.toLowerCase(), name, color: 'sky', position, pinPosition: null, layout: null, unread: position === 0 ? 150 : position,
        })),
        uncategorized: null,
        feeds: [],
        unreadTotal: 0,
        itemTotal: 0,
    };
}

function newest(): ItemSummary {
    const sortAt = new Date().toISOString();

    return {
        id: 'id-n1', shortId: 'n1', title: 'Newest one', url: 'https://example.test/n1', author: null, summary: '', imageUrl: null, publishedAt: sortAt, sortAt,
        firstSeenAt: sortAt, hasFullContent: true, isLinkOnly: false, discussionUrl: null, isRead: false,
        feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: null, health: 'active' },
    } as ItemSummary;
}

const NO_ITEMS: ItemListResponse = { items: [], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };

let api: ApiStub;
let client: QueryClient;

function seed(names: string[]) {
    seedReaderCache(client, { categories: categoryList(names), subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
}

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    api.answer('GET', '/api/items', { body: NO_ITEMS }, { body: NO_ITEMS });
});

afterEach(() => {
    api.restore();
    client.clear();
});

const AsReader = ({ children }: { children: ReactNode }) => (
    <ReaderQueries client={client}>
        <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
    </ReaderQueries>
);

// The names of the categories the list shows, in order.
function shownNames() {
    const list = screen.getByRole('list', { name: /categories/i });

    return within(list).getAllByRole('link').map((link) => link.textContent?.replace(/[\d+]+ unread$/, ''));
}

describe('a missing category', () => {
    test("shows the reader's first four categories, not the newest articles", () => {
        seed(NAMES);

        render(<CategoryNotFound />, { wrapper: AsReader });

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Your Other Categories');
        expect(shownNames()).toEqual(['Design', 'Film', 'Food', 'Music']);
        expect(screen.getByRole('link', { name: /Design/ }).getAttribute('href')).toBe('/category/design');
        expect(screen.getByRole('link', { name: /Design/ }).textContent).toContain('99+ unread');
        expect(screen.queryByText('Newest on Front Page')).toBeNull();
    });

    test('Shuffle swaps in four other categories', () => {
        seed(NAMES);
        render(<CategoryNotFound />, { wrapper: AsReader });

        fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));

        const shown = shownNames();

        expect(shown).toHaveLength(4);
        expect(shown.every((name) => ['Science', 'Sport', 'Travel', 'Words'].includes(name ?? ''))).toBe(true);
    });

    test('with fewer than four others, Shuffle fills up with some of those just shown', () => {
        seed(NAMES.slice(0, 5));
        render(<CategoryNotFound />, { wrapper: AsReader });

        fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));

        expect(new Set(shownNames()).size).toBe(4);
        expect(shownNames()).toContain('Science');
    });

    test('has no Shuffle when four categories or fewer are all shown', () => {
        seed(NAMES.slice(0, 4));
        render(<CategoryNotFound />, { wrapper: AsReader });

        expect(shownNames()).toEqual(['Design', 'Film', 'Food', 'Music']);
        expect(screen.queryByRole('button', { name: 'Shuffle' })).toBeNull();
    });

    // A reader with no categories has nothing to offer here, so the newest articles stay.
    test("falls back to All Items' newest when the reader has no categories", async () => {
        api.restore();
        api = stubApi();
        api.answer('GET', '/api/items', { body: { ...NO_ITEMS, items: [newest()] } });
        seed([]);
        render(<CategoryNotFound />, { wrapper: AsReader });

        expect(await screen.findByText('Newest on Front Page')).toBeTruthy();
        expect(screen.queryByRole('list', { name: /categories/i })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Shuffle' })).toBeNull();
    });

    // The guest catalogue's categories aren't the guest's own.
    test('a guest sees them headed Other Categories', () => {
        seed(NAMES);
        api.answer('GET', /\/api\/guest\/items/, { body: NO_ITEMS });
        render(
            <QueryClientProvider client={client}>
                <LibrarySourceContext value={GUEST_SOURCE}>
                    <ReaderNavStoreProvider>
                        <CategoryNotFound />
                    </ReaderNavStoreProvider>
                </LibrarySourceContext>
            </QueryClientProvider>,
        );

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Other Categories');
        expect(shownNames()).toEqual(['Design', 'Film', 'Food', 'Music']);
    });
});
