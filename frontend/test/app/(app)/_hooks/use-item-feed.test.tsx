// useItemFeed: a guest's chosen colors come from their shell; a reader's rows never look for them on the device.

import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { renderHook } from '@testing-library/react';
import { expect, spyOn, test } from 'bun:test';
import { useItemFeed } from '../../../../src/app/(app)/_hooks/use-item-feed';
import { CATEGORY_FIELDS_KEY } from '../../../../src/features/categories/category-field-vars';
import { ReaderScreen } from '../../../helpers/reader';

withDom();

const ITEM: ItemSummary = {
    id: 'a1',
    shortId: 'a1',
    feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'css-tricks', iconUrl: null, categoryId: 'design', health: 'active', language: null },
    title: 'Styling scrollbars',
    url: 'https://example.test/a1',
    author: null,
    summary: '',
    imageUrl: null,
    publishedAt: '2026-12-01T00:00:00.000Z',
    sortAt: '2026-12-01T00:00:00.000Z',
    firstSeenAt: '2026-12-01T00:00:00.000Z',
    isRead: false,
    hasFullContent: false,
    isLinkOnly: false,
    discussionUrl: null,
};

test('a reader’s row reads nothing from the device', () => {
    const read = spyOn(Storage.prototype, 'getItem');

    renderHook(() => useItemFeed(ITEM), { wrapper: ReaderScreen });

    expect(read.mock.calls.filter(([key]) => key === CATEGORY_FIELDS_KEY)).toEqual([]);
    read.mockRestore();
});
