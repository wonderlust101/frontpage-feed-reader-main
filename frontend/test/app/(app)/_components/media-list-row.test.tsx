// MediaListRow: a Media row in the list, its picture in the article's category colour (ink for none) and its sticker the feed's live name.

import '../../../helpers/popover';
import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { type QueryClient } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { MediaListRow } from '../../../../src/app/(app)/_components/media-list-row';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST, ReaderQueries } from '../../../helpers/reader';

withDom();

const SORT_AT = '2026-12-04T15:15:00Z';
let client: QueryClient;
let readActions: ReadActionsStub;

beforeEach(() => {
    client = createQueryClient();
    readActions = stubReadActions();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
});

// happy-dom calls every img complete; a test that says otherwise has it put back here, whatever it failed on.
const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete');

afterEach(() => {
    client.clear();

    if (complete)
        Object.defineProperty(HTMLImageElement.prototype, 'complete', complete);
    else
        Reflect.deleteProperty(HTMLImageElement.prototype, 'complete');
});

// The item's own feed fields are from when it was read: the lists hold the feed's live name and category.
function item(feedId: string, overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: 'a1',
        shortId: 'a1',
        feed: { id: feedId, title: 'An old name', slug: feedId, iconUrl: null, categoryId: null, health: 'active', language: null },
        title: 'Article 1',
        url: 'https://example.test/1',
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: SORT_AT,
        sortAt: SORT_AT,
        firstSeenAt: SORT_AT,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
        ...overrides,
    };
}

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderQueries client={client}>
            <FeedbackProvider>
                <ReadActionsContext value={readActions.actions}>
                    <ReaderNavStoreProvider>
                        <ul>{children}</ul>
                    </ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

function renderRow(article: ItemSummary, priority = false) {
    const view = render(<MediaListRow item={article} scope={{ kind: 'all' }} timeLabel="2h ago" dateTime={SORT_AT} fullTime="December 4" isNew={false} variant="picture" priority={priority} />, { wrapper: Session });

    return { ...view, box: view.container.querySelector<HTMLElement>('article [data-state]') };
}

describe('MediaListRow', () => {
    test('the pattern takes the feed\'s category colour, and the sticker its live name', () => {
        const { box } = renderRow(item('f-ux'));

        expect(box?.style.getPropertyValue('--picture-field')).toBe('var(--color-field-sky)');
        expect(box?.querySelector('svg')?.dataset.pattern).toBe('field');
        expect(box?.querySelector('span[aria-hidden="true"]')?.textContent).toBe('U');
    });

    test('a feed with no category draws the ink pattern', () => {
        const { box } = renderRow(item('f-misc'));

        expect(box?.style.getPropertyValue('--picture-field')).toBe('');
        expect(box?.querySelector('svg')?.dataset.pattern).toBe('ink');
    });

    test('a feed in a category with no colour draws the ink pattern too', () => {
        client.setQueryData(subscriptionsQuery.queryKey, { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((entry) => (entry.feedId === 'f-ux' ? { ...entry, categoryId: 'film' } : entry)) });

        const { box } = renderRow(item('f-ux'));

        expect(box?.querySelector('svg')?.dataset.pattern).toBe('ink');
    });

    test('the first visible picture loads at once', () => {
        // This one is still on its way.
        Object.defineProperty(HTMLImageElement.prototype, 'complete', { get: () => false, configurable: true });

        const { box } = renderRow(item('f-ux', { imageUrl: 'http://localhost:4000/api/images/thumbs/a1/0123' }), true);

        expect(box?.querySelector('img')?.getAttribute('fetchpriority')).toBe('high');
    });

    test('keeps the read dot and the article\'s menu, whose Mark as read reaches the list', async () => {
        const { container } = renderRow(item('f-ux'));

        expect(container.querySelector('.read-dot')?.hasAttribute('data-read')).toBe(false);

        act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
        await act(async () => screen.getByRole('menuitem', { name: 'Mark as Read' }).click());

        expect(readActions.marks).toEqual([{ ids: ['a1'], isRead: true }]);
    });
});
