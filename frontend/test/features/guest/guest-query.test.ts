// The guest's browser reads: the reader's cache keys, no cookie sent, the device's read marks laid over every answer,
// counts asked once per cut-off with `since` floored, and a failed answer thrown.

import type { ItemCountsResponse, ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { guestCountsQuery, guestFeedsQuery, guestItemQuery, guestItemsQuery } from '../../../src/features/guest/guest-query';
import type { ReadMarks } from '../../../src/features/guest/read-marks';
import { RequestError } from '../../../src/lib/api/browser';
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
        feed: { id: FEED, title: 'BBC News', iconUrl: null, categoryId: 'world-news', health: 'active' },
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

function counts(unread: number): ItemCountsResponse {
    return {
        total: { items: 10, unread },
        categories: [{ categoryId: 'world-news', items: 10, unread }],
        feeds: [{ feedId: FEED, categoryId: 'world-news', items: 10, unread }],
    };
}

describe('guestItemsQuery', () => {
    test('uses the reader’s key, sends no cookie and lays the device’s marks over the rows', async () => {
        marks.marks = { fresh: { isRead: true, feedId: FEED, categoryId: 'world-news', firstSeenAt: '2026-12-18T09:00:00.000Z' } };
        answer('/api/guest/items?category=world-news', page([item('fresh', '2026-12-18T09:00:00.000Z'), item('new', '2026-12-18T10:00:00.000Z'), item('old', '2026-12-10T10:00:00.000Z')]));

        const options = guestItemsQuery({ kind: 'category', id: 'world-news' }, null, false, readMarks);
        const rows = options.select!(await client.fetchInfiniteQuery(options));

        expect([...options.queryKey]).toEqual(itemsKey({ kind: 'category', id: 'world-news' }));
        expect(calls[0]?.init.credentials).toBe('omit');
        expect(rows.map((row) => [row.id, row.isRead])).toEqual([['fresh', true], ['new', false], ['old', true]]);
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
        const neighbour = { id: 'n1', title: 'n1', sortAt: START, isRead: false, feed: { id: FEED, title: 'BBC News', iconUrl: null } };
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
});

describe('guestCountsQuery', () => {
    test('asks once per cut-off with `since` floored to the minute, and adds up the unread', async () => {
        marks.cutoffs = { 'c/world-news': '2026-12-18T10:00:30.000Z' };
        answer(`/api/guest/items/counts?since=${encodeURIComponent(START)}`, counts(8));
        answer(`/api/guest/items/counts?since=${encodeURIComponent('2026-12-18T10:00:00.000Z')}`, counts(3));

        const options = guestCountsQuery(readMarks);
        const data = await client.fetchQuery(options);

        expect([...options.queryKey]).toEqual([...ITEM_COUNTS_KEY]);
        expect(calls.map((call) => decodeURIComponent(call.url.slice(call.url.indexOf('since=') + 6)))).toEqual([START, '2026-12-18T10:00:00.000Z']);
        expect(calls.every((call) => call.init.credentials === 'omit')).toBe(true);
        expect(data.total).toEqual({ items: 10, unread: 3 });
    });

    test('throws when one of its calls fails', async () => {
        answer(`/api/guest/items/counts?since=${encodeURIComponent(START)}`, {}, 500);

        expect(await client.fetchQuery(guestCountsQuery(readMarks)).catch((caught: unknown) => caught)).toBeInstanceOf(RequestError);
    });
});

describe('guestFeedsQuery', () => {
    test('reads the catalogue’s feeds without a cookie', async () => {
        answer('/api/guest/feeds', { feeds: [] });

        expect(await client.fetchQuery(guestFeedsQuery)).toEqual({ feeds: [] });
        expect(calls[0]?.init.credentials).toBe('omit');
    });
});
