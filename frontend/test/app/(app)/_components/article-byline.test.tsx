// ArticleByline: one line of matching links, the feed then the category; a feed's own page has none.

import '../../../helpers/navigation';
import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { type QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ArticleByline } from '../../../../src/app/(app)/_components/article-byline';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { CATEGORY_LIST, SUBSCRIPTION_LIST, PREFERENCES, ReaderQueries } from '../../../helpers/reader';

withDom();

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';
let client: QueryClient;

beforeEach(() => {
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
});

afterEach(() => client.clear());

function item(): ItemSummary {
    return {
        id: 'a1',
        shortId: 'a1',
        feed: { id: 'f-long', slug: 'f-long', iconUrl: null, health: 'active', language: null, title: LONG_NAME, categoryId: 'design' },
        title: 'Article',
        url: 'https://example.test/1',
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: '2026-12-10T10:00:00.000Z',
        sortAt: '2026-12-10T10:00:00.000Z',
        firstSeenAt: '2026-12-10T10:00:00.000Z',
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

function renderByline(scope: ItemScope) {
    return render(
        <ReaderQueries client={client}>
            <ArticleByline item={item()} scope={scope} />
        </ReaderQueries>,
    );
}

describe('ArticleByline', () => {
    test('a long feed name is whole in the byline text', () => {
        const { container } = renderByline({ kind: 'all' });

        expect(container.textContent).toContain(LONG_NAME);
    });

    // "● Name →": the arrow runs on from the name's last letter, so a wrapped name ends its last line with it.
    test('each link is its name alone, with no arrow after it', () => {
        renderByline({ kind: 'all' });

        for (const name of [LONG_NAME, 'Design']) {
            const link = screen.getByRole('link', { name: nameIgnoringSpaces(name) });

            expect(link.querySelector('svg:not([data-sticker] svg)')).toBeNull();
            expect(link.textContent).toEndWith(name);
        }
    });

    test('the feed link and the category link point to their pages', () => {
        renderByline({ kind: 'all' });

        expect(screen.getByRole('link', { name: nameIgnoringSpaces(LONG_NAME) }).getAttribute('href')).toBe('/feed/f-long');
        expect(screen.getByRole('link', { name: nameIgnoringSpaces('Design') }).getAttribute('href')).toBe('/category/design');
    });

    test('a feed\'s own page has no feed link', () => {
        const { container } = renderByline({ kind: 'feed', id: 'f-long', slug: 'f-long' });

        expect(container.querySelector('a')).toBeNull();
    });
});
