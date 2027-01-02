// Pinning as the shell uses it: shown at once, taken back on failure, and read again when another tab changed the pins.

import { withDom } from '../../../helpers/dom';
import { MAX_PINS, type CategoryListResponse, type PinsRequest } from '@frontpage/shared';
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

const FAILED = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };
const FILM_PINNED: CategoryListResponse = { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => (category.id === 'film' ? { ...category, pinPosition: 0 } : category)) };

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
        expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Not pinned' });
    });

    test.each(['pin', 'unpin'] as const)('%s, and it was deleted elsewhere: the lists are read again, so its row goes', async (action) => {
        const without: CategoryListResponse = { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.filter((category) => category.id !== 'film') };

        api.answer('POST', action === 'pin' ? '/api/pins' : '/api/pins/delete', { status: 404, body: { error: { code: 'category_not_found', message: '', retryable: false } } });
        api.answer('GET', '/api/categories', { body: without });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderReaderLibrary({ categories: action === 'pin' ? CATEGORY_LIST : FILM_PINNED, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        await act(async () => void (await result.current.pins[action]([{ type: 'category', id: 'film' }])));

        await waitFor(() => expect(result.current.categories.state.categories.map((category) => category.id)).toEqual(['design']));
        expect(shownToast()?.message).toBe('Looks like that category was deleted in another tab.');
    });

    describe('pinned at a place', () => {
        const design = { type: 'category' as const, id: 'design' };
        const film = { type: 'category' as const, id: 'film' };
        const places = (library: ReaderLibrary) => library.categories.state.categories.map((category) => category.pinPosition);

        // Film is pinned; Design is put before it.
        function pinFirst() {
            const { result } = renderReaderLibrary({ categories: FILM_PINNED, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

            act(() => void result.current.pins.pin([design], [design, film]));

            return result;
        }

        test('it is there at once, and the order is sent once the pin is saved', async () => {
            api.answer('POST', '/api/pins', { held: true, body: {} });
            api.answer('PUT', '/api/pins/order', { status: 204 });

            const result = pinFirst();

            await waitFor(() => expect(places(result.current)).toEqual([0, 1]));
            expect(api.requests.map((request) => request.path)).toEqual(['/api/pins']);

            await act(async () => api.release());
            await waitFor(() => expect(api.requests.map((request) => request.path)).toEqual(['/api/pins', '/api/pins/order']));
            expect(api.requests[1]?.body).toEqual({ pins: [design, film] });
            expect(places(result.current)).toEqual([0, 1]);
        });

        test('when only the order is refused, it goes to the end, where the server has it', async () => {
            api.answer('POST', '/api/pins', { body: {} });
            api.answer('PUT', '/api/pins/order', FAILED);

            const result = pinFirst();

            await waitFor(() => expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Not moved' }));
            expect(places(result.current)).toEqual([1, 0]);
        });

        test('when the pin is refused, no order is sent and the others stay as they were', async () => {
            api.answer('POST', '/api/pins', FAILED);

            const result = pinFirst();

            await waitFor(() => expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Not pinned' }));
            expect(places(result.current).map((place) => place !== null)).toEqual([false, true]);
            expect(api.requests).toHaveLength(1);
        });
    });

    test('an unpin that fails says so, and Try Again sends it again', async () => {
        api.answer('POST', '/api/pins/delete', FAILED, { status: 204 });

        const { result } = renderReaderLibrary({ categories: FILM_PINNED, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        await act(async () => result.current.pins.unpin([{ type: 'category', id: 'film' }]));
        expect(film(result.current).pinPosition).toBe(0);
        expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Still pinned' });

        await act(async () => shownToast()?.onRetry?.());
        await waitFor(() => expect(film(result.current).pinPosition).toBeNull());
        expect(api.requests.map((request) => request.body)).toEqual([{ pins: [{ type: 'category', id: 'film' }] }, { pins: [{ type: 'category', id: 'film' }] }]);
    });

    test('a move that fails goes back and says so, and Try Again moves it', async () => {
        api.answer('PUT', '/api/pins/order', FAILED, { status: 204 });

        const { result } = renderReaderLibrary({
            categories: { ...FILM_PINNED, categories: CATEGORY_LIST.categories.map((category, index) => ({ ...category, pinPosition: index })) },
            subscriptions: SUBSCRIPTION_LIST,
            preferences: PREFERENCES,
        });

        await act(async () => result.current.pins.reorder([{ type: 'category', id: 'film' }, { type: 'category', id: 'design' }]));
        expect(film(result.current).pinPosition).toBe(1);
        expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Not moved' });

        await act(async () => shownToast()?.onRetry?.());
        await waitFor(() => expect(film(result.current).pinPosition).toBe(0));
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

    describe('moved quickly', () => {
        const REFUSED = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };
        const order = (ids: string) => [...ids].map((id) => ({ type: 'category' as const, id }));

        // Three pins, a b c, in that order.
        function renderPins() {
            const categories = ['a', 'b', 'c'].map((id, position) => (
                { id, slug: id, name: id, color: null, position, pinPosition: position, layout: null, unread: 0 }
            ));
            const { result } = renderReaderLibrary({
                categories: { ...CATEGORY_LIST, categories },
                subscriptions: SUBSCRIPTION_LIST,
                preferences: PREFERENCES,
            });

            return {
                pins: () => result.current.pins,
                shown: () => result.current.categories.state.categories
                    .filter((category) => category.pinPosition !== null)
                    .sort((one, other) => one.pinPosition! - other.pinPosition!)
                    .map((category) => category.id)
                    .join(''),
            };
        }

        const sent = () => api.requests.map(({ method, body }) => `${method} ${(body as PinsRequest).pins.map((pin) => pin.id).join('')}`);

        // The first request, held until now.
        async function answerFirst() {
            await waitFor(() => expect(sent()).toHaveLength(1));
            await act(async () => api.release());
        }

        test('each change waits for the one before, in the order they were made', async () => {
            api.answer('PUT', '/api/pins/order', { held: true }, {});
            api.answer('POST', '/api/pins/delete', {});

            const { pins, shown } = renderPins();

            await act(async () => {
                void pins().reorder(order('bac'));
                void pins().unpin(order('c'));
                void pins().reorder(order('ab'));
            });

            await waitFor(() => expect(shown()).toBe('ab'));
            expect(sent()).toEqual(['PUT bac']);

            await answerFirst();
            await waitFor(() => expect(sent()).toEqual(['PUT bac', 'POST c', 'PUT ab']));
            expect(shown()).toBe('ab');
        });

        test('a refused move leaves the newer one showing, and says nothing', async () => {
            api.answer('PUT', '/api/pins/order', { held: true, ...REFUSED }, {});

            const { pins, shown } = renderPins();

            await act(async () => {
                void pins().reorder(order('bac'));
                void pins().reorder(order('bca'));
            });
            await answerFirst();

            await waitFor(() => expect(sent()).toEqual(['PUT bac', 'PUT bca']));
            expect(shown()).toBe('bca');
            expect(shownToast()).toBeNull();
        });

        test('two refused moves go back to the order that was saved', async () => {
            api.answer('PUT', '/api/pins/order', { held: true, ...REFUSED }, REFUSED);

            const { pins, shown } = renderPins();

            await act(async () => {
                void pins().reorder(order('bac'));
                void pins().reorder(order('bca'));
            });
            await answerFirst();

            await waitFor(() => expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Not moved' }));
            expect(shown()).toBe('abc');
        });

        test('a refused move brings back no pin taken off meanwhile', async () => {
            api.answer('PUT', '/api/pins/order', { held: true, ...REFUSED });
            api.answer('POST', '/api/pins/delete', {});

            const { pins, shown } = renderPins();

            await act(async () => {
                void pins().reorder(order('bac'));
                void pins().unpin(order('c'));
            });
            await answerFirst();

            await waitFor(() => expect(sent()).toEqual(['PUT bac', 'POST c']));
            expect(shown()).toBe('ab');
        });
    });
});
