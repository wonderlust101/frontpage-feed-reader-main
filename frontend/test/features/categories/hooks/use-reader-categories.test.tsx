// The reader's categories as the shell uses them: what shows at once, what a failure takes back, and what goes to the
// server. Written against the hand-made store first, so the move to the query cache must keep every answer.

import { withDom } from '../../../helpers/dom';
import type { CategoriesUndo, DeleteCategoriesResponse } from '@frontpage/shared';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, found, navigations, renderReaderLibrary, shownToast, SUBSCRIPTION_LIST, type ReaderLibrary } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

function design(library: ReaderLibrary) {
    return found(library.categories.state.categories.find((category) => category.id === 'design'));
}

function undoFor(id: string, feedIds: string[]): DeleteCategoriesResponse {
    const category = found(CATEGORY_LIST.categories.find((entry) => entry.id === id));

    return { undo: { deleted: [{ category: { ...category, createdAt: '2026-11-01T00:00:00.000Z' }, feedIds }] } as unknown as CategoriesUndo };
}

describe('recolor', () => {
    test('shows at once', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true });

        const { result } = renderReaderLibrary();

        act(() => void result.current.categories.recolor(design(result.current), 'lemon'));

        expect(design(result.current)).toMatchObject({ color: 'lemon' });
        await act(async () => api.release());
    });

    test('a failed recolor undoes only its own attempt', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } }, { body: { category: {} } });

        const { result } = renderReaderLibrary();
        const before = design(result.current);

        act(() => void result.current.categories.recolor(before, 'lemon'));
        await act(async () => result.current.categories.recolor(design(result.current), 'rose'));
        await act(async () => api.release());

        await waitFor(() => expect(shownToast(result.current)?.tone).toBe('error'));
        expect(design(result.current)).toMatchObject({ color: 'rose' });
        expect(shownToast(result.current)).toMatchObject({ message: 'Design is still Sky, not Lemon.' });
        expect(shownToast(result.current)?.onRetry).toBeFunction();
    });
});

describe('reorder', () => {
    test('a reorder made while one saves sends only the newest order after it', async () => {
        api.answer('PUT', '/api/categories/order', { held: true, status: 204 }, { status: 204 });

        const { result } = renderReaderLibrary();

        act(() => void result.current.categories.move(design(result.current), 'down'));
        act(() => void result.current.categories.move(design(result.current), 'up'));
        act(() => void result.current.categories.move(design(result.current), 'down'));
        await act(async () => api.release());

        await waitFor(() => expect(api.requests.filter((request) => request.method === 'PUT')).toHaveLength(2));
        expect(api.requests.at(-1)?.body).toEqual({ ids: ['film', 'design'] });
    });

    test('categories changed in another tab reloads the list and says so', async () => {
        api.answer('PUT', '/api/categories/order', { status: 409, body: { error: { code: 'categories_changed', message: '', retryable: false } } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => void result.current.categories.move(design(result.current), 'down'));

        await waitFor(() => expect(shownToast(result.current)?.message).toStartWith('Your categories changed in another tab'));
        expect(api.requests.filter((request) => request.method === 'GET' && request.path === '/api/categories')).toHaveLength(1);
    });
});

describe('delete', () => {
    test('two deletes join one toast, and Undo restores both in order', async () => {
        api.answer('POST', '/api/categories/delete', { body: undoFor('design', ['s-css', 's-ux']) }, { body: undoFor('film', []) });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST }, { body: SUBSCRIPTION_LIST });
        api.answer('POST', '/api/categories/restore', { body: { categories: CATEGORY_LIST.categories, failed: [] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();
        const [first, second] = result.current.categories.state.categories.map((category) => found(category));

        await act(async () => void (await result.current.categories.remove([first])));
        await act(async () => void (await result.current.categories.remove([second])));

        expect(shownToast(result.current)?.message).toBe('Design and Film. Their feeds are in Uncategorized.');
        await act(async () => shownToast(result.current)?.onUndo?.());

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/categories/restore')).toBeTrue());

        const restore = api.requests.find((request) => request.path === '/api/categories/restore');

        expect((restore?.body as CategoriesUndo).deleted.map((entry) => entry.category.id)).toEqual(['design', 'film']);
        await waitFor(() => expect(result.current.categories.state.categories.map((category) => category.id)).toEqual(['design', 'film']));
    });
});

describe('names', () => {
    test('a taken name is refused without a request', async () => {
        const { result } = renderReaderLibrary();
        let outcome: unknown;

        await act(async () => {
            outcome = await result.current.categories.create('design', null);
        });

        expect(outcome).toMatchObject({ error: { onField: true } });
        expect(api.requests).toHaveLength(0);
    });

    test('a category deleted elsewhere reloads the list on rename', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 404, body: { error: { code: 'category_not_found', message: '', retryable: false } } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.categories.rename(design(result.current), 'Craft')));

        await waitFor(() => expect(api.requests.some((request) => request.method === 'GET' && request.path === '/api/categories')).toBeTrue());
    });
});

describe('staying in step with the server', () => {
    test('a list read in flight when a write starts never lands', async () => {
        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
        api.answer('PATCH', '/api/categories/design', { body: { category: {} } });

        const { result } = renderReaderLibrary();

        act(() => void result.current.categories.reload());
        await act(async () => result.current.categories.recolor(design(result.current), 'lemon'));
        await act(async () => api.release());

        expect(design(result.current)).toMatchObject({ color: 'lemon' });
    });

    test('a 401 on a write sends the reader to sign in', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.categories.recolor(design(result.current), 'lemon'));

        await waitFor(() => expect(navigations).toEqual(['/sign-in?next=%2Fuser']));
    });
});
