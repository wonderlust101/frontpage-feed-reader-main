// The reader's tabs share read changes: a change heard from another tab lands in this tab's lists and counts, a message
// that isn't one is ignored, and another reader's channel is never heard.

import { withDom } from '../../../helpers/dom';
import type { ItemListResponse } from '@frontpage/shared';
import type { InfiniteData } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { itemsKey } from '../../../../src/features/items/items-query';
import { newItemsKey } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { renderReaderLibrary } from '../../../helpers/reader';

withDom();

let api: ApiStub;
let others: BroadcastChannel[] = [];

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    others.forEach((channel) => channel.close());
    others = [];
});

const LIST_KEY = itemsKey({ kind: 'feed', id: 'f-css' });

// Marks no row this list has, and empties f-css: once Design counts 1 unread, it and all sent before it were heard.
const COUNTS_ONLY = { kind: 'marked', itemIds: ['elsewhere'], isRead: true, feeds: [{ feedId: 'f-css', categoryId: 'design', items: 9, unread: 0 }] };

function otherTab(readerKey: string): BroadcastChannel {
    const channel = new BroadcastChannel(`frontpage-read:${readerKey}`);

    others.push(channel);

    return channel;
}

function rendered() {
    const library = renderReaderLibrary(undefined, 'reader-1');

    library.client.setQueryData<InfiniteData<ItemListResponse, string | null>>(LIST_KEY, {
        pages: [{ items: [{ id: 'a', shortId: 'a', feed: { id: 'f-css', title: 'CSS', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active', language: null }, title: 'A', url: null, author: null, summary: '', imageUrl: null, publishedAt: null, sortAt: '2026-12-01T00:00:00.000Z', firstSeenAt: '2026-12-01T00:00:00.000Z', hasFullContent: false, isLinkOnly: false, discussionUrl: null, isRead: false }], nextCursor: null, asOf: '2026-12-01T00:00:00.000Z', hasPictures: null }],
        pageParams: [null],
    });

    return library;
}

function isRead(library: ReturnType<typeof rendered>): boolean | undefined {
    return library.client.getQueryData<InfiniteData<ItemListResponse>>(LIST_KEY)?.pages[0]?.items[0]?.isRead;
}

describe('useReadSync', () => {
    test("another tab's change marks the row and sets the counts", async () => {
        const library = rendered();

        act(() => otherTab('reader-1').postMessage({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [{ feedId: 'f-css', categoryId: 'design', items: 9, unread: 0 }] }));

        await waitFor(() => expect(isRead(library)).toBe(true));
        await waitFor(() => expect(library.result.current.categories.state.categories[0]?.unread).toBe(1));
    });

    test('the channel stays open across redraws, so a message after one still lands', async () => {
        const library = rendered();

        library.rerender();
        act(() => otherTab('reader-1').postMessage({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [] }));

        await waitFor(() => expect(isRead(library)).toBe(true));
    });

    test("another tab's marked list takes the new articles the server had off the news", async () => {
        const library = rendered();
        const looks = newItemsKey({ kind: 'all' }, false, 232);
        const row = library.client.getQueryData<InfiniteData<ItemListResponse>>(LIST_KEY)!.pages[0]!.items[0]!;

        library.client.setQueryData<InfiniteData<ItemListResponse>>(looks, { pages: [{ items: [row, { ...row, id: 'late', firstSeenAt: '2026-12-02T00:00:00.000Z' }], nextCursor: null, asOf: '2026-12-02T00:01:00.000Z', hasPictures: null }], pageParams: [null] });
        act(() => otherTab('reader-1').postMessage({ kind: 'scope', scope: { kind: 'feed', id: 'f-css' }, feeds: [], asOf: '2026-12-01T12:00:00.000Z' }));

        const readStates = () => library.client.getQueryData<InfiniteData<ItemListResponse>>(looks)?.pages[0]?.items.map((item) => item.isRead);

        await waitFor(() => expect(readStates()).toEqual([true, false]));
    });

    test("a message that isn't a read change changes nothing", async () => {
        const library = rendered();

        const tab = otherTab('reader-1');

        act(() => {
            tab.postMessage({ kind: 'marked', itemIds: 'a', isRead: true, feeds: [] });
            tab.postMessage(COUNTS_ONLY);
        });

        // The good message after it has landed, so the bad one was heard, and dropped.
        await waitFor(() => expect(library.result.current.categories.state.categories[0]?.unread).toBe(1));
        expect(isRead(library)).toBe(false);
    });

    test("another reader's channel is never heard", async () => {
        const library = rendered();

        act(() => {
            otherTab('reader-2').postMessage({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [] });
            otherTab('reader-1').postMessage(COUNTS_ONLY);
        });

        await waitFor(() => expect(library.result.current.categories.state.categories[0]?.unread).toBe(1));
        expect(isRead(library)).toBe(false);
    });

    test("this tab's own change goes out to the others", async () => {
        api.answer('PUT', '/api/items/read', { body: { updated: ['a'], counts: { feeds: [] } } });

        const library = rendered();
        const heard: unknown[] = [];

        otherTab('reader-1').onmessage = (event) => void heard.push(event.data);

        const row = library.client.getQueryData<InfiniteData<ItemListResponse>>(LIST_KEY)?.pages[0]?.items[0];

        await act(async () => void (row && (await library.result.current.setRead([row], true))));

        await waitFor(() => expect(heard).toEqual([{ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [] }]));
    });
});
