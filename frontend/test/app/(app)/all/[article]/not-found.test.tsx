// The three article routes' not-found: the reader's calm Missing state (ReaderGone, DESIGN.md's Reader view "Not found")
// for All items, so it names no feed, and no stickers (not-found pages carry none).

import { withDom } from '../../../../helpers/dom';
import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ComponentType, ReactNode } from 'react';
import { seedReaderCache } from '../../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../../src/app/(app)/_lib/reader-nav-store';
import { ReadActionsContext } from '../../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider } from '../../../../../src/components/feedback/feedback-store';
import { itemCountsQuery } from '../../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { stubReadActions } from '../../../../helpers/read-actions';
import { CATEGORY_LIST, PREFERENCES, ReaderQueries, SUBSCRIPTION_LIST } from '../../../../helpers/reader';

withDom();

// The pages share the reader's frame with the server-side reader route, as the article pages do.
mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {}, prefetch: async () => {} }));

const { default: AllArticleNotFound } = await import('../../../../../src/app/(app)/all/[article]/not-found');
const { default: CategoryArticleNotFound } = await import('../../../../../src/app/(app)/category/[slug]/[article]/not-found');
const { default: FeedArticleNotFound } = await import('../../../../../src/app/(app)/feed/[slug]/[article]/not-found');

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
    client.setQueryData(itemCountsQuery.queryKey, { total: { items: 2, unread: 2 }, categories: [], feeds: [] });
});

afterEach(() => {
    api.restore();
    client.clear();
});

function summary(shortId: string, title: string): ItemSummary {
    const sortAt = new Date().toISOString();

    return {
        id: `id-${shortId}`, shortId, title, url: `https://example.test/${shortId}`, author: null, summary: '', imageUrl: null, publishedAt: sortAt, sortAt,
        firstSeenAt: sortAt, hasFullContent: true, isLinkOnly: false, discussionUrl: null, isRead: false,
        feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active' },
    } as ItemSummary;
}

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderQueries client={client}>
            <FeedbackProvider>
                <ReadActionsContext value={stubReadActions().actions}>
                    <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

describe('an article route that leads nowhere', () => {
    test.each([
        ['All items', AllArticleNotFound],
        ['a category', CategoryArticleNotFound],
        ['a feed', FeedArticleNotFound],
    ] as [string, ComponentType][])('in %s, shows the Missing state with the way to All items and its newest articles', async (_, Page) => {
        const page: ItemListResponse = { items: [summary('n1', 'Newest one'), summary('n2', 'Newest two')], nextCursor: null, asOf: new Date().toISOString(), hasPictures: null };

        api.answer('GET', '/api/items', { body: page });

        const { container } = render(<Page />, { wrapper: Session });

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This article isn’t here');
        expect(screen.getByText('Missing')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Go to All items' }).getAttribute('href')).toBe('/all');
        expect(await screen.findByText('Newest in All items')).toBeTruthy();
        expect(screen.getByRole('link', { name: /Newest one/ }).getAttribute('href')).toBe('/all/n1');
        expect(container.querySelector('.stickers')).toBeNull();
    });
});
