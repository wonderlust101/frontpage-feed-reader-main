// ArticleByline: one line of matching links, the feed then the category; a feed's own page has none.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ArticleByline } from '../../../../src/app/user/_components/article-byline';
import { seedReaderCache } from '../../../../src/app/user/_components/reader-session';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { CATEGORY_LIST, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';
let client: QueryClient;

beforeEach(() => {
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST });
});

afterEach(() => client.clear());

function item(): ItemSummary {
    return {
        id: 'a1',
        feed: { id: 'f-long', iconUrl: null, health: 'active', title: LONG_NAME, categoryId: 'design' },
        title: 'Article',
        url: 'https://example.test/1',
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: '2026-12-10T10:00:00.000Z',
        sortAt: '2026-12-10T10:00:00.000Z',
        hasFullContent: false,
        isRead: false,
    };
}

function renderByline(scope: ItemScope) {
    return render(
        <QueryClientProvider client={client}>
            <ArticleByline item={item()} scope={scope} />
        </QueryClientProvider>,
    );
}

describe('ArticleByline', () => {
    test('a long feed name is whole in the byline text', () => {
        const { container } = renderByline({ kind: 'all' });

        expect(container.textContent).toContain(LONG_NAME);
    });

    test('the feed link and the category link point to their pages', () => {
        renderByline({ kind: 'all' });

        expect(screen.getByRole('link', { name: LONG_NAME }).getAttribute('href')).toBe('/user/f/f-long');
        expect(screen.getByRole('link', { name: 'Design' }).getAttribute('href')).toBe('/user/c/design');
    });

    test('both links share one form: underlined name, forward arrow last', () => {
        renderByline({ kind: 'all' });

        for (const name of [LONG_NAME, 'Design']) {
            const link = screen.getByRole('link', { name });

            expect(link.querySelector('.underline')).not.toBeNull();
            expect(link.lastElementChild?.tagName.toLowerCase()).toBe('svg');
        }
    });

    test('a feed\'s own page has no feed link', () => {
        const { container } = renderByline({ kind: 'feed', id: 'f-long' });

        expect(container.querySelector('a')).toBeNull();
    });
});
