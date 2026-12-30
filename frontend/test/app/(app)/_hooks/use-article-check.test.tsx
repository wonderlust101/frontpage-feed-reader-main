// useArticleCheck: while a list is on screen, the sidebar's counts are read every 15 minutes, and the lists' totals with
// them; never while hidden, offline or saving.

import { withDom } from '../../../helpers/dom';
import type { CategoriesResponse } from '@frontpage/shared';
import { focusManager, onlineManager, QueryClientProvider, useQuery, type QueryClient } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { Activity } from 'react';
import { ARTICLE_CHECK_MS, useArticleCheck } from '../../../../src/app/(app)/_hooks/use-article-check';
import { categoriesQuery } from '../../../../src/features/categories/categories-query';
import { itemCountsQuery, newItemsQuery } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST } from '../../../helpers/reader';

withDom();

const COUNTS = { total: { items: 10, unread: 4 }, categories: [], feeds: [] };
const SAME = { body: CATEGORY_LIST };
const MORE: { body: CategoriesResponse } = {
    body: { ...CATEGORY_LIST, unreadTotal: 9, itemTotal: 15, counts: { total: { items: 15, unread: 9 }, categories: [], feeds: [] } },
};

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    jest.useFakeTimers();
    api = stubApi();
    client = createQueryClient();
    client.setQueryData(categoriesQuery.queryKey, CATEGORY_LIST);
    client.setQueryData(itemCountsQuery.queryKey, COUNTS);
});

afterEach(() => {
    jest.useRealTimers();
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
    api.restore();
    client.clear();
});

// The shell's reads of both, and the list page's check.
function Shell() {
    useQuery(categoriesQuery);
    useQuery(itemCountsQuery);

    return null;
}

function ListPage() {
    useArticleCheck();

    return null;
}

function app(page: 'shown' | 'hidden' | 'left' = 'shown') {
    return (
        <QueryClientProvider client={client}>
            <Shell />
            {page !== 'left' && <Activity mode={page === 'shown' ? 'visible' : 'hidden'}><ListPage /></Activity>}
        </QueryClientProvider>
    );
}

async function pass(ms: number) {
    await act(async () => {
        jest.advanceTimersByTime(ms);

        // The answers land in promises and the cache tells its readers from a timer: let both run dry.
        for (let turn = 0; turn < 20; turn += 1) {
            await Promise.resolve();
            jest.advanceTimersByTime(0);
        }
    });
}

function asked() {
    return api.requests.map((request) => request.path);
}

describe('useArticleCheck', () => {
    test("asks for the sidebar's counts once every 15 minutes, and nothing else when nothing arrived", async () => {
        api.answer('GET', '/api/categories', SAME, SAME);
        render(app());
        await pass(ARTICLE_CHECK_MS - 1000);
        expect(asked()).toEqual([]);

        await pass(1000);
        expect(asked()).toEqual(['/api/categories']);

        await pass(ARTICLE_CHECK_MS);
        expect(asked()).toEqual(['/api/categories', '/api/categories']);
    });

    test('the totals come with that answer when articles arrived', async () => {
        api.answer('GET', '/api/categories', MORE);
        render(app());
        await pass(ARTICLE_CHECK_MS);

        expect(asked()).toEqual(['/api/categories']);
        expect(client.getQueryData(itemCountsQuery.queryKey)?.total.items).toBe(15);
    });

    test.each([
        ['the tab is hidden', () => focusManager.setFocused(false)],
        ['offline', () => onlineManager.setOnline(false)],
        ['a write is saving', () => void client.getMutationCache().build(client, { mutationFn: () => new Promise(() => {}) }).execute(undefined)],
    ])('skips a turn while %s', async (_, begin) => {
        render(app());
        act(begin);
        await pass(ARTICLE_CHECK_MS);

        expect(asked()).toEqual([]);
    });

    test('a look for new articles that failed is tried again, though no more arrived', async () => {
        const looks = newItemsQuery({ kind: 'all' }, false, CATEGORY_LIST.itemTotal);

        function Button() {
            useQuery(looks);

            return null;
        }

        api.answer('GET', '/api/items', { status: 400, body: { error: { code: 'bad_request', message: 'No', retryable: false } } }, { body: { items: [], nextCursor: null, asOf: '2026-12-27T14:00:00.000Z', hasPictures: null } });
        api.answer('GET', '/api/categories', SAME, SAME);
        render(<>{app()}<QueryClientProvider client={client}><Button /></QueryClientProvider></>);
        await pass(0);
        await pass(ARTICLE_CHECK_MS);
        expect(asked()).toEqual(['/api/items', '/api/categories', '/api/items']);

        // Answered, it is left alone.
        await pass(ARTICLE_CHECK_MS);
        expect(asked()).toHaveLength(4);
    });

    test('a failed check changes nothing, and the next one still runs', async () => {
        // Not one the cache tries again by itself.
        api.answer('GET', '/api/categories', { status: 400, body: { error: { code: 'bad_request', message: 'No', retryable: false } } }, SAME);
        render(app());
        await pass(ARTICLE_CHECK_MS);
        expect(client.getQueryData(categoriesQuery.queryKey)).toEqual(CATEGORY_LIST);

        await pass(ARTICLE_CHECK_MS);
        expect(asked()).toHaveLength(2);
    });

    test.each(['hidden', 'left'] as const)('stops once its page is %s', async (page) => {
        const { rerender } = render(app());

        rerender(app(page));
        await pass(2 * ARTICLE_CHECK_MS);

        expect(asked()).toEqual([]);
    });
});
