// Pinning as the shell uses it: shown at once, taken back on failure, and read again when another tab changed the pins.

import { withDom } from '../../../helpers/dom';
import { MAX_PINS, type CategoryListResponse } from '@frontpage/shared';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, found, renderReaderLibrary, shownToast, SUBSCRIPTION_LIST, type ReaderLibrary, PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

function film(library: ReaderLibrary) {
    return found(library.categories.state.categories.find((category) => category.id === 'film'));
}

describe('pins', () => {
    test('pinning past the limit asks nothing and says why', async () => {
        const full: CategoryListResponse = {
            ...CATEGORY_LIST,
            categories: [
                ...CATEGORY_LIST.categories,
                ...Array.from({ length: MAX_PINS }, (_, index) => ({ id: `p${index}`, slug: `p${index}`, name: `P${index}`, color: null, position: index + 2, pinPosition: index, layout: null, unread: 0 })),
            ],
        };
        const { result } = renderReaderLibrary({ categories: full, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        let isPinned: boolean | undefined;

        await act(async () => {
            isPinned = await result.current.pins.pin([{ type: 'category', id: 'film' }]);
        });

        expect(isPinned).toBeFalse();
        expect(api.requests).toHaveLength(0);
        expect(shownToast()?.message).toStartWith(`Pinned is full at ${MAX_PINS}`);
    });

    test('two pins in the same moment take the next two places', async () => {
        api.answer('POST', '/api/pins', { body: {} }, { body: {} });

        const { result } = renderReaderLibrary();

        await act(async () => {
            void result.current.pins.pin([{ type: 'category', id: 'design' }]);
            void result.current.pins.pin([{ type: 'category', id: 'film' }]);
        });

        await waitFor(() => expect(result.current.categories.state.categories.map((category) => category.pinPosition)).toEqual([0, 1]));
    });

    test('a failed pin takes it back', async () => {
        api.answer('POST', '/api/pins', { held: true, status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        const { result } = renderReaderLibrary();

        act(() => void result.current.pins.pin([{ type: 'category', id: 'film' }]));
        await waitFor(() => expect(film(result.current).pinPosition).toBe(0));
        await act(async () => api.release());

        await waitFor(() => expect(film(result.current).pinPosition).toBeNull());
        expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Not pinned.' });
    });

    test('pins changed in another tab reads both lists again', async () => {
        const categories = CATEGORY_LIST.categories.map((category, index) => ({ ...category, pinPosition: index }));
        const pinned: CategoryListResponse = { ...CATEGORY_LIST, categories };

        api.answer('PUT', '/api/pins/order', { status: 409, body: { error: { code: 'pins_changed', message: '', retryable: false } } });
        api.answer('GET', '/api/categories', { body: pinned });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderReaderLibrary({ categories: pinned, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        await act(async () => result.current.pins.reorder([{ type: 'category', id: 'film' }, { type: 'category', id: 'design' }]));

        const reads = () => api.requests.filter((request) => request.method === 'GET').map((request) => request.path).sort();

        await waitFor(() => expect(reads()).toEqual(['/api/categories', '/api/subscriptions']));
    });
});
