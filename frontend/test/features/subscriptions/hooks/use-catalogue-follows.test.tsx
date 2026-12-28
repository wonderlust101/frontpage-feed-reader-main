// Following catalogue feeds and undoing it: what goes to the server, and what the reader's cached list holds after.

import { withDom } from '../../../helpers/dom';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useCatalogueFollows } from '../../../../src/features/subscriptions/hooks/use-catalogue-follows';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const NASA = subscription('s-nasa', 'f-nasa', 'NASA', 'science');
const QUANTA = subscription('s-quanta', 'f-quanta', 'Quanta', 'science');
const LIMIT = { status: 409, body: { error: { code: 'subscription_limit_reached', message: '', retryable: false } } };

withDom();

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    client.setQueryData(subscriptionsQuery.queryKey, SUBSCRIPTION_LIST);
});

afterEach(() => {
    api.restore();
    client.clear();
});

function listed() {
    return client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.map((entry) => entry.id);
}

// No provider: the hook writes to the cache it is given, wherever it renders.
function renderFollows() {
    return renderHook(() => useCatalogueFollows(client)).result.current;
}

describe('useCatalogueFollows', () => {
    test('follows many in one request, and puts them all in the list', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [NASA, QUANTA], newCategoryIds: ['science'], newSubscriptionIds: ['s-nasa', 's-quanta'] } });

        const { follow } = renderFollows();
        const { data } = await act(() => follow(['f-nasa', 'f-quanta']));

        expect(api.requests.map((request) => request.body)).toEqual([{ feedIds: ['f-nasa', 'f-quanta'] }]);
        expect(data?.newCategoryIds).toEqual(['science']);
        expect(listed()).toEqual(['s-css', 's-ux', 's-misc', 's-nasa', 's-quanta']);
    });

    test('a refused follow leaves the list as it was', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', LIMIT);

        const { follow } = renderFollows();
        const { failure } = await act(() => follow(['f-nasa']));

        expect(failure?.code).toBe('subscription_limit_reached');
        expect(listed()).toEqual(['s-css', 's-ux', 's-misc']);
    });

    test('an undo names the categories to take along, and one already gone elsewhere counts as undone', async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } }, { status: 404, body: { error: { code: 'subscription_not_found', message: '', retryable: false } } });

        const { undo } = renderFollows();

        expect(await act(() => undo('s-css', ['design']))).toBeNull();
        expect(await act(() => undo('s-ux', []))).toBeNull();
        expect(api.requests.map((request) => request.body)).toEqual([{ ids: ['s-css'], emptyCategoryIds: ['design'] }, { ids: ['s-ux'], emptyCategoryIds: [] }]);
        expect(listed()).toEqual(['s-misc']);
    });

    test('a lost answer is looked up on the server, for a follow and for an undo', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', { networkError: true }, { networkError: true });
        api.answer('POST', '/api/subscriptions/delete', { networkError: true }, { networkError: true });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [NASA] } }, { body: { subscriptions: [NASA, QUANTA] } }, { body: { subscriptions: [NASA, QUANTA] } }, { networkError: true });

        const { follow, undo } = renderFollows();

        // Only one of the two is there, so it didn't go through: a follow is all or none.
        expect((await act(() => follow(['f-nasa', 'f-quanta']))).failure?.status).toBe(0);
        expect((await act(() => follow(['f-nasa', 'f-quanta']))).data).toEqual({ subscriptions: [NASA, QUANTA], newCategoryIds: [], newSubscriptionIds: [] });
        expect(listed()).toEqual(['s-css', 's-ux', 's-misc', 's-nasa', 's-quanta']);

        expect(await act(() => undo('s-css', []))).toBeNull();
        expect((await act(() => undo('s-nasa', [])))?.status).toBe(0);
        expect(listed()).toEqual(['s-ux', 's-misc', 's-nasa', 's-quanta']);
    });

    test('a list still on its way is asked for again, so the new feed is in it', async () => {
        client.clear();
        api.answer('GET', '/api/subscriptions', { held: true, body: { subscriptions: [] } }, { body: { subscriptions: [NASA] } });
        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [NASA], newCategoryIds: [], newSubscriptionIds: ['s-nasa'] } });

        const { result } = renderHook(() => {
            useQuery(subscriptionsQuery, client);

            return useCatalogueFollows(client);
        });

        await act(() => result.current.follow(['f-nasa']));

        expect(listed()).toEqual(['s-nasa']);
    });
});
