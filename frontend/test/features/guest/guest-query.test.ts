// The guest's browser reads: the reader's cache keys, no cookie sent, the device's read marks laid over every answer,
// counts asked once per cut-off with `since` floored, and a failed answer thrown.

import type { ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { guestFeedsQuery, guestItemQuery, guestItemsQuery } from '../../../src/features/guest/guest-query';
import type { ReadMarks } from '../../../src/features/guest/read-marks';
import { RequestError } from '../../../src/lib/api/browser';
import { itemCountsQuery } from '../../../src/lib/query/item-queries';
import { ITEM_COUNTS_KEY, itemKey, itemsKey } from '../../../src/lib/query/keys';

interface Call { url: string; init: RequestInit }

const realFetch = globalThis.fetch;

const START = '2026-12-17T15:00:00.000Z';

const FEED = '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21';

let calls: Call[];

let answers: Map<string, { status: number; body: unknown }>;

let client: QueryClient;

let marks: ReadMarks;

const readMarks = () => marks;

beforeEach(() => {
    calls = [];
    answers = new Map();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    marks = { version: 1, start: START, cutoffs: {}, marks: {} };
    globalThis.fetch = (async (url: string, init: RequestInit) => {
        calls.push({ url, init });

        const path = url.slice(url.indexOf('/api/'));
        const answer = answers.get(path);

        if (!answer)
            throw new Error(`Unanswered request: ${path}`);

        return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
});

afterEach(() => {
    globalThis.fetch = realFetch;
    client.clear();
});

function answer(path: string, body: unknown, status = 200) {
    answers.set(path, { status, body });
}

function item(id: string, firstSeenAt: string): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: FEED, title: 'BBC News', slug: FEED, iconUrl: null, categoryId: 'world-news', health: 'active', language: null },
        title: id,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: firstSeenAt,
        firstSeenAt,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

function page(items: ItemSummary[]): ItemListResponse {
    return { items, nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };
}

describe('guestItemsQuery', () => {
    // An article that arrives between two pages moves the last one of the first onto the second.
    test('an article on two pages is shown once', () => {
        const page = (...ids: string[]): ItemListResponse => ({ items: ids.map((id) => item(id, '2026-12-18T09:00:00.000Z')), nextCursor: null, asOf: '2026-12-18T10:00:00.000Z', hasPictures: null });
        const { select } = guestItemsQuery({ kind: 'all' }, null, false, () => ({}) as ReadMarks);

        expect(select?.({ pages: [page('a', 'b'), page('b', 'c')], pageParams: [null, 'x'] })?.map((shown) => shown.id)).toEqual(['a', 'b', 'c']);
    });

    test('uses the reader’s key, sends no cookie and lays the device’s marks over the rows', async () => {
        marks.marks = { fresh: { isRead: true, feedId: FEED, categoryId: 'world-news', firstSeenAt: '2026-12-18T09:00:00.000Z' } };
        answer('/api/guest/items?category=world-news', page([item('fresh', '2026-12-18T09:00:00.000Z'), item('new', '2026-12-18T10:00:00.000Z'), item('old', '2026-12-10T10:00:00.000Z')]));

        const options = guestItemsQuery({ kind: 'category', id: 'world-news' }, null, false, readMarks);
        const rows = options.select!(await client.fetchInfiniteQuery(options));

        expect([...options.queryKey]).toEqual(itemsKey({ kind: 'category', id: 'world-news' }));
        expect(calls[0]?.init.credentials).toBe('omit');
        expect(rows.map((row) => [row.id, row.isRead])).toEqual([['fresh', true], ['new', false], ['old', true]]);
    });

    test('never sends the server key, even where it is set', async () => {
        process.env.GUEST_SERVER_KEY = 'k'.repeat(32);
        answer('/api/guest/items', page([]));

        await client.fetchInfiniteQuery(guestItemsQuery({ kind: 'all' }, null, false, readMarks)).finally(() => delete process.env.GUEST_SERVER_KEY);

        expect(new Headers(calls[0]?.init.headers).get('x-guest-server-key')).toBeNull();
    });

    test('with Unread only, keeps the unread rows under the filtered key', async () => {
        answer('/api/guest/items', page([item('new', '2026-12-18T10:00:00.000Z'), item('old', '2026-12-10T10:00:00.000Z')]));

        const options = guestItemsQuery({ kind: 'all' }, null, true, readMarks);
        const rows = options.select!(await client.fetchInfiniteQuery(options));

        expect([...options.queryKey]).toEqual(itemsKey({ kind: 'all' }, true));
        expect(rows.map((row) => row.id)).toEqual(['new']);
    });

    test('throws on a failed answer', async () => {
        answer('/api/guest/items', { error: { code: 'internal_error', message: '', retryable: true } }, 500);

        const error = await client.fetchInfiniteQuery(guestItemsQuery({ kind: 'all' }, null, false, readMarks)).catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(RequestError);
        expect((error as RequestError).failure.status).toBe(500);
    });
});

describe('guestItemQuery', () => {
    test('uses the reader’s key and marks the article and its neighbours from the device', async () => {
        const neighbour = { id: 'n1', shortId: 'n1', title: 'n1', sortAt: START, isRead: false, feed: { id: FEED, title: 'BBC News', slug: FEED, iconUrl: null } };
        const response: ItemResponse = {
            item: { ...item('i1', '2026-12-10T10:00:00.000Z'), contentHtml: '', updatedAt: null, readingMinutes: 1 },
            newer: neighbour,
            older: null,
        };

        marks.marks = { n1: { isRead: true, feedId: FEED, categoryId: 'world-news', firstSeenAt: START } };
        answer('/api/guest/items/i1?feed=' + FEED, response);

        const options = guestItemQuery({ kind: 'feed', id: FEED }, 'i1', null, readMarks);
        const data = await client.fetchQuery(options);

        expect([...options.queryKey]).toEqual([...itemKey({ kind: 'feed', id: FEED }, 'i1')]);
        expect(calls[0]?.init.credentials).toBe('omit');
        expect(data.item.isRead).toBe(true);
        expect(data.newer?.isRead).toBe(true);
    });

    test('a neighbour with no mark shows read, and one marked unread shows unread', async () => {
        const neighbour = { id: 'n1', shortId: 'n1', title: 'n1', sortAt: START, isRead: false, feed: { id: FEED, title: 'BBC News', slug: FEED, iconUrl: null } };
        const response: ItemResponse = {
            item: { ...item('i1', '2026-12-10T10:00:00.000Z'), contentHtml: '', updatedAt: null, readingMinutes: 1 },
            newer: neighbour,
            older: { ...neighbour, id: 'n2' },
        };

        marks.marks = { n2: { isRead: false, feedId: FEED, categoryId: 'world-news', firstSeenAt: START } };
        answer('/api/guest/items/i1', response);

        const data = await client.fetchQuery(guestItemQuery({ kind: 'all' }, 'i1', null, readMarks));

        expect(data.newer?.isRead).toBe(true);
        expect(data.older?.isRead).toBe(false);
    });
});

describe('itemCountsQuery', () => {
    test('never asks the API itself: a guest\'s shell, or a reader\'s categories, write the counts', async () => {
        const unsubscribe = new QueryObserver(client, itemCountsQuery).subscribe(() => {});

        await new Promise((resolve) => setTimeout(resolve, 10));
        unsubscribe();

        expect(calls).toEqual([]);
        // Waiting, not failed: it never tried.
        expect(client.getQueryState(ITEM_COUNTS_KEY)?.status).toBe('pending');
    });
});

describe('guestFeedsQuery', () => {
    test('reads the catalogue’s feeds without a cookie', async () => {
        answer('/api/guest/feeds', { feeds: [] });

        expect(await client.fetchQuery(guestFeedsQuery)).toEqual({ feeds: [] });
        expect(calls[0]?.init.credentials).toBe('omit');
    });
});
