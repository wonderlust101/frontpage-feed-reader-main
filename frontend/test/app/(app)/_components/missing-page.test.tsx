// MissingPage: the reader's Missing state for a list that isn't here, as a missing article has it (DESIGN.md, Reader view
// "Not found"): why (in a guest's words for a guest), a way on (home by default, or where the page says), All items' newest.
// Then the category and feed addresses that use it.

import { withDom } from '../../../helpers/dom';
import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ComponentType, ReactNode } from 'react';
import { MissingPage } from '../../../../src/app/(app)/_components/missing-page';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { createQueryClient } from '../../../../src/lib/query/client';
import { readerCategoryHref } from '../../../../src/lib/routes';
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
    // Each render reads All items' newest.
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
    test('link goes where it is told; default stays Go to All items', () => {
        const { unmount } = render(<MissingPage title="Gone" body="It went." />, { wrapper: AsReader });

        expect(screen.getByRole('link', { name: 'Go to All items' }).getAttribute('href')).toBe('/all');
        unmount();

        render(<MissingPage title="Gone" body="It went." link={{ href: readerCategoryHref('design'), label: 'Go to Design' }} />, { wrapper: AsReader });

        expect(screen.getByRole('link', { name: 'Go to Design' }).getAttribute('href')).toBe('/category/design');
        expect(screen.queryByRole('link', { name: 'Go to All items' })).toBeNull();
    });

    test("is the Missing state a missing article has: the ghost row, the Missing pill, what and why, the way on, All items' newest", async () => {
        const { container } = render(<MissingPage title="This category isn’t here" body="It may have been renamed or deleted." />, { wrapper: AsReader });

        expect(container.querySelector('.gone-row')).toBeTruthy();
        expect(screen.getByText('Missing')).toBeTruthy();
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This category isn’t here');
        expect(screen.getByText('We couldn’t open this link.')).toBeTruthy();
        expect(screen.getByText('It may have been renamed or deleted.')).toBeTruthy();
        expect(await screen.findByText('Newest in All items')).toBeTruthy();
        expect(screen.getByRole('link', { name: /Newest one/ }).getAttribute('href')).toBe('/all/n1');
        expect(container.querySelector('.stickers')).toBeNull();
    });

    // A guest can't delete a category or unsubscribe from a feed: the catalogue is fixed, so the reader's why doesn't fit.
    test('a guest is told why in their own words', () => {
        const { unmount } = render(<MissingPage title="This feed isn’t here" body="You may have unsubscribed from it, or the link is wrong." />, { wrapper: AsReader });

        expect(screen.getByText(/unsubscribed/)).toBeTruthy();
        unmount();

        api.answer('GET', /\/api\/guest\/items/, { body: NEWEST });
        render(
            <QueryClientProvider client={client}>
                <LibrarySourceContext value={GUEST_SOURCE}>
                    <ReaderNavStoreProvider>
                        <MissingPage title="This feed isn’t here" body="You may have unsubscribed from it, or the link is wrong." />
                    </ReaderNavStoreProvider>
                </LibrarySourceContext>
            </QueryClientProvider>,
        );

        expect(screen.queryByText(/unsubscribed/)).toBeNull();
        expect(screen.getByText('The link may be old, or the address has a typo.')).toBeTruthy();
    });
});

// The page's heading, whether it says the why it's given, and its way on.
function shown(Page: ComponentType, why: string) {
    const { unmount } = render(<Page />, { wrapper: AsReader });
    const link = screen.getByRole('link', { name: /^Go to/ });
    const result = [screen.getByRole('heading', { level: 1 }).textContent, screen.queryByText(why) !== null, `${link.textContent} ${link.getAttribute('href')}`];

    unmount();

    return result;
}

describe('the pages that use it', () => {
    test('a category or feed address says what may have happened to it', () => {
        const category = 'It may have been renamed or deleted, or the link is wrong.';
        const feed = 'You may have unsubscribed from it, or it was renamed, or the link is wrong.';

        expect(shown(CategoryNotFound, category)).toEqual(['This category isn’t here', true, 'Go to All items /all']);
        expect(shown(FeedNotFound, feed)).toEqual(['This feed isn’t here', true, 'Go to All items /all']);
    });
});
