// useLibrarySource: screens read the shell's library source, and fail loudly outside a shell that provides one.
// The shared screens read everything through it, so under a stub source they draw its data and send no API request.

import { withDom } from '../../../helpers/dom';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import '../../../helpers/popover';
import '../../../helpers/navigation';
import type { ItemCountsResponse, ItemDetail, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Suspense, type ReactNode } from 'react';
import { ListFrame } from '../../../../src/app/(app)/_components/list-frame';
import { ReaderPage } from '../../../../src/app/(app)/_components/reader-page';
import { LibrarySourceContext, useLibrarySource, type LibrarySource } from '../../../../src/app/(app)/_lib/library-source';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { LayoutActionsContext, ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { categoriesQuery } from '../../../../src/features/categories/categories-query';
import { itemCountsQuery, itemQuery, itemsQuery, type ItemScope } from '../../../../src/features/items/items-query';
import { preferencesQuery } from '../../../../src/features/preferences/preferences-query';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';
import { stubReadActions } from '../../../helpers/read-actions';

withDom();

describe('useLibrarySource', () => {
    test('returns the source the shell provides', () => {
        const wrapper = ({ children }: { children: ReactNode }) => <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>;
        const { result } = renderHook(() => useLibrarySource(), { wrapper });

        expect(result.current).toBe(READER_SOURCE);
    });

    test('throws outside a provider', () => {
        expect(() => renderHook(() => useLibrarySource())).toThrow('useLibrarySource must be used inside');
    });
});

const SCOPE: ItemScope = { kind: 'all' };
const SORT_AT = new Date().toISOString();
const COUNTS: ItemCountsResponse = { total: { items: 1, unread: 1 }, categories: [], feeds: [] };
const DETAIL: ItemDetail = {
    id: 'a1',
    shortId: 'a1',
    feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active', language: null },
    title: 'From the stub source',
    url: 'https://example.test/a1',
    author: null,
    summary: '',
    imageUrl: null,
    publishedAt: SORT_AT,
    sortAt: SORT_AT,
    firstSeenAt: SORT_AT,
    hasFullContent: true,
    isLinkOnly: false,
    discussionUrl: null,
    isRead: false,
    contentHtml: '<p>Body from the stub</p>',
    updatedAt: null,
    readingMinutes: 1,
};
const LIST: ItemListResponse = { items: [DETAIL], nextCursor: null, asOf: SORT_AT, hasPictures: null };
const ARTICLE: ItemResponse = { item: DETAIL, newer: null, older: null };

// The reader's option shapes with every read answered from fixtures: nothing here may reach the network.
const STUB_SOURCE: LibrarySource = {
    items: (scope, first, unreadOnly) => ({ ...itemsQuery(scope, first, unreadOnly), queryFn: async () => LIST }),
    item: (scope, itemId, first) => ({ ...itemQuery(scope, itemId, first), queryFn: async () => ARTICLE }),
    counts: { ...itemCountsQuery, queryFn: async () => COUNTS },
    categories: { ...categoriesQuery, queryFn: async () => CATEGORY_LIST },
    subscriptions: { ...subscriptionsQuery, queryFn: async () => SUBSCRIPTION_LIST },
    preferences: { ...preferencesQuery, queryFn: async () => PREFERENCES },
    isGuest: false,
    categoryColor: READER_SOURCE.categoryColor,
    places: READER_SOURCE.places,
};

// A promise that has already answered, as React reads it without suspending.
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
});

afterEach(() => {
    api.restore();
    client.clear();
});

function Shell({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={client}>
            <LibrarySourceContext value={STUB_SOURCE}>
                <FeedbackProvider>
                    <ReadActionsContext value={stubReadActions().actions}>
                        <LayoutActionsContext value={{ setPageLayout: async () => true }}>
                            <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                        </LayoutActionsContext>
                    </ReadActionsContext>
                </FeedbackProvider>
            </LibrarySourceContext>
        </QueryClientProvider>
    );
}

describe('the library source seam', () => {
    test('ListFrame with its article list draws the stub source and requests nothing from the API', async () => {
        await act(async () => {
            render(
                <Suspense>
                    <ListFrame
                        scope={SCOPE}
                        title="Front Page"
                        color="var(--color-field-lemon)"
                        firstPage={settled(null)}
                        unreadOnly={false}
                        menu={() => null}
                    />
                </Suspense>,
                { wrapper: Shell },
            );
        });

        expect((await screen.findAllByText('From the stub source')).length).toBeGreaterThan(0);
        expect(api.requests).toEqual([]);
    });

    test('ReaderPage draws the stub source and requests nothing from the API', async () => {
        await act(async () => {
            render(
                <Suspense>
                    <ReaderPage scope={SCOPE} shortId="a1" response={settled(undefined)} />
                </Suspense>,
                { wrapper: Shell },
            );
        });

        expect(await screen.findByRole('heading', { level: 1, name: 'From the stub source' })).toBeTruthy();
        expect(api.requests).toEqual([]);
    });
});
