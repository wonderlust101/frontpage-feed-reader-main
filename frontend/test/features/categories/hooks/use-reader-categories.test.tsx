// The reader's categories as the shell uses them: what shows at once, what a failure takes back, and what goes to the
// server. Written against the hand-made store first, so the move to the query cache must keep every answer.

import { withDom } from '../../../helpers/dom';
import type { CategoriesUndo, DeleteCategoriesResponse } from '@frontpage/shared';
import { act, waitFor } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { UNDO_WINDOW_MS } from '../../../../src/components/feedback/toast-queue';
import { CATEGORY_LIST, found, navigations, renderReaderLibrary, shownToast, SUBSCRIPTION_LIST, type ReaderLibrary, PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    setSystemTime();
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

        // Before the server answers: the request is still held.
        await waitFor(() => expect(design(result.current)).toMatchObject({ color: 'lemon' }));
        await act(async () => api.release());
    });

    test('a failed recolor undoes only its own attempt', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } }, { body: { category: {} } });

        const { result } = renderReaderLibrary();
        const before = design(result.current);

        act(() => void result.current.categories.recolor(before, 'lemon'));
        await act(async () => void result.current.categories.recolor(design(result.current), 'rose'));
        await act(async () => api.release());

        await waitFor(() => expect(shownToast()?.tone).toBe('error'));
        expect(design(result.current)).toMatchObject({ color: 'rose' });
        expect(shownToast()).toMatchObject({ message: 'Design is still Sky, not Lemon.' });
        expect(shownToast()?.onRetry).toBeFunction();
    });
});

describe('two quick changes', () => {
    const REFUSED = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

    test('both colors refused: it is back to the saved one, not to the first of the two', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, ...REFUSED }, REFUSED, REFUSED);

        const { result, client } = renderReaderLibrary();

        await act(async () => void result.current.categories.recolor(design(result.current), 'lemon'));
        await waitFor(() => expect(design(result.current).color).toBe('lemon'));
        await act(async () => void result.current.categories.recolor(design(result.current), 'rose'));
        await act(async () => api.release());
        await waitFor(() => expect(client.isMutating()).toBe(0));

        await waitFor(() => expect(design(result.current).color).toBe('sky'));
        expect(shownToast()?.message).toBe('Design is still Sky, not Rose.');

        // Tried again, and refused again.
        await act(async () => shownToast()?.onRetry?.());
        await waitFor(() => expect(api.requests).toHaveLength(3));
        await waitFor(() => expect(design(result.current).color).toBe('sky'));
    });

    test('the first saved, the second refused: it is back to the first', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, body: { category: {} } }, REFUSED);

        const { result } = renderReaderLibrary();

        await act(async () => void result.current.categories.recolor(design(result.current), 'lemon'));
        await act(async () => void result.current.categories.recolor(design(result.current), 'rose'));
        await act(async () => api.release());

        await waitFor(() => expect(shownToast()?.message).toBe('Design is still Lemon, not Rose.'));
        expect(design(result.current).color).toBe('lemon');
    });

    test('the second color is sent once the first has answered, so the last one picked is the one kept', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, body: { category: {} } }, { body: { category: {} } });

        const { result } = renderReaderLibrary();
        const sent = () => api.requests.map((request) => request.body);

        await act(async () => void result.current.categories.recolor(design(result.current), 'lemon'));
        await act(async () => void result.current.categories.recolor(design(result.current), 'rose'));
        expect(sent()).toEqual([{ color: 'lemon' }]);

        await act(async () => api.release());
        await waitFor(() => expect(sent()).toEqual([{ color: 'lemon' }, { color: 'rose' }]));
    });

    test('both names refused: the saved name is back, and the second is told why', async () => {
        const taken = { status: 409, body: { error: { code: 'category_name_taken', message: '', retryable: false } } };

        api.answer('PATCH', '/api/categories/design', { held: true, ...taken }, taken);

        const { result } = renderReaderLibrary();
        let second: Promise<unknown> | undefined;

        await act(async () => void result.current.categories.rename(design(result.current), 'Craft'));
        await waitFor(() => expect(design(result.current).name).toBe('Craft'));
        await act(async () => {
            second = result.current.categories.rename(design(result.current), 'Crafts');
        });
        await act(async () => api.release());

        expect(await second).toMatchObject({ message: 'You already have a category called that.' });
        await waitFor(() => expect(design(result.current).name).toBe('Design'));
    });
});

describe('reorder', () => {
    // Each move is awaited: the cache tells React about a change on a later tick, and a move must see the one before.
    test('a reorder made while one saves waits, then the order showing is sent', async () => {
        api.answer('PUT', '/api/categories/order', { held: true, status: 204 }, { status: 204 });

        const { result, client } = renderReaderLibrary();
        const orders = () => api.requests.filter((request) => request.method === 'PUT').map((request) => request.body);

        await act(async () => void result.current.categories.move(design(result.current), 'down'));
        await waitFor(() => expect(orders()).toHaveLength(1));
        await act(async () => void result.current.categories.move(design(result.current), 'up'));
        expect(orders()).toHaveLength(1);
        await act(async () => api.release());

        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(orders()).toEqual([{ ids: ['film', 'design'] }, { ids: ['design', 'film'] }]);
    });

    test('a failed order with a newer one waiting sends the newer one, with no error', async () => {
        api.answer('PUT', '/api/categories/order', { held: true, status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } }, { status: 204 });

        const { result, client } = renderReaderLibrary();
        const orders = () => api.requests.filter((request) => request.method === 'PUT').map((request) => request.body);

        await act(async () => void result.current.categories.move(design(result.current), 'down'));
        await waitFor(() => expect(orders()).toHaveLength(1));
        await act(async () => void result.current.categories.move(design(result.current), 'up'));
        await act(async () => api.release());

        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(orders()).toEqual([{ ids: ['film', 'design'] }, { ids: ['design', 'film'] }]);
        expect(shownToast()).toBeNull();
        expect(result.current.categories.state.categories.map((category) => category.id)).toEqual(['design', 'film']);
    });

    test('two moves that are both refused leave the order the server has', async () => {
        const refused = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };
        const craft = { id: 'craft', slug: 'craft', name: 'Craft', color: null, position: 2, pinPosition: null, layout: null, unread: 0 };

        api.answer('PUT', '/api/categories/order', { held: true, ...refused }, refused);

        const categories = { ...CATEGORY_LIST, categories: [...CATEGORY_LIST.categories, craft] };
        const { result, client } = renderReaderLibrary({ categories, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        const shown = () => result.current.categories.state.categories.map((category) => category.id);

        await act(async () => void result.current.categories.move(design(result.current), 'down'));
        await waitFor(() => expect(shown()).toEqual(['film', 'design', 'craft']));
        await act(async () => void result.current.categories.move(design(result.current), 'down'));
        await waitFor(() => expect(shown()).toEqual(['film', 'craft', 'design']));
        await act(async () => api.release());

        await waitFor(() => expect(shownToast()?.lead).toBe('Couldn’t move'));
        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(shown()).toEqual(['design', 'film', 'craft']);
    });

    test('a category created while an order saves sends no second order', async () => {
        api.answer('PUT', '/api/categories/order', { held: true, status: 204 });
        api.answer('POST', '/api/categories', { body: { category: { id: 'craft', slug: 'craft', name: 'Craft', color: null, position: 2, pinPosition: null } } });

        const { result, client } = renderReaderLibrary();

        act(() => void result.current.categories.move(design(result.current), 'down'));
        await act(async () => void (await result.current.categories.create('Craft', null)));
        await act(async () => api.release());

        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(api.requests.filter((request) => request.method === 'PUT')).toHaveLength(1);
        expect(shownToast()).toBeNull();
    });

    test('categories changed in another tab reloads the list and says so', async () => {
        api.answer('PUT', '/api/categories/order', { status: 409, body: { error: { code: 'categories_changed', message: '', retryable: false } } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => void result.current.categories.move(design(result.current), 'down'));

        await waitFor(() => expect(shownToast()?.message).toStartWith('Your categories changed in another tab'));
        expect(api.requests.filter((request) => request.method === 'GET' && request.path === '/api/categories')).toHaveLength(1);
    });
});

describe('focus', () => {
    test('Undo after a delete sends focus to the categories that came back', async () => {
        api.answer('POST', '/api/categories/delete', { body: undoFor('design', []) });
        api.answer('POST', '/api/categories/restore', { body: { categories: CATEGORY_LIST.categories, failed: [] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.categories.remove([design(result.current)])));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(focusCalls).toEqual(['categories:design']));
    });

    test("Try again after a failed recolor sends focus to the category's row", async () => {
        api.answer('PATCH', '/api/categories/design', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } }, { body: { category: {} } });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => result.current.categories.recolor(design(result.current), 'rose'));
        await waitFor(() => expect(shownToast()?.tone).toBe('error'));
        await act(async () => shownToast()?.onRetry?.());

        expect(focusCalls).toEqual(['categories:design']);
    });

    test("the delete toast, closed from inside, sends focus to the screen's home", async () => {
        api.answer('POST', '/api/categories/delete', { body: undoFor('design', []) });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.categories.remove([design(result.current)])));
        act(() => shownToast()?.refocus?.());

        expect(focusCalls).toEqual(['home']);
    });
});

describe('delete', () => {
    test('two deletes join one toast, and Undo restores both in order', async () => {
        api.answer('POST', '/api/categories/delete', { body: undoFor('design', ['s-css', 's-ux']) }, { body: undoFor('film', []) });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST }, { body: SUBSCRIPTION_LIST });
        api.answer('POST', '/api/categories/restore', { body: { categories: CATEGORY_LIST.categories, failed: [] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();
        const { categories } = result.current.categories.state;
        const first = found(categories[0]);
        const second = found(categories[1]);

        await act(async () => void (await result.current.categories.remove([first])));
        await act(async () => void (await result.current.categories.remove([second])));

        expect(shownToast()).toMatchObject({ name: 'Design and Film', message: 'Their feeds are in Uncategorized.', windowMs: UNDO_WINDOW_MS });
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/categories/restore')).toBeTrue());

        const restore = api.requests.find((request) => request.path === '/api/categories/restore');

        expect((restore?.body as CategoriesUndo).deleted.map((entry) => entry.category.id)).toEqual(['design', 'film']);
        await waitFor(() => expect(result.current.categories.state.categories.map((category) => category.id)).toEqual(['design', 'film']));
    });
});

describe('rename', () => {
    test('shows the new name before the server answers', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, body: { category: { ...CATEGORY_LIST.categories[0], name: 'Craft' } } });

        const { result } = renderReaderLibrary();

        act(() => void result.current.categories.rename(design(result.current), 'Craft'));

        await waitFor(() => expect(design(result.current).name).toBe('Craft'));
        await act(async () => api.release());
    });

    test('a refused rename puts the old name back and says why', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 409, body: { error: { code: 'category_name_taken', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();
        let problem: unknown;

        await act(async () => {
            problem = await result.current.categories.rename(design(result.current), 'Craft');
        });

        expect(problem).toEqual({ message: 'You already have a category called that.', onField: true });
        await waitFor(() => expect(design(result.current).name).toBe('Design'));
    });

    test('a refusal that a newer rename has replaced is moot', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, status: 409, body: { error: { code: 'category_name_taken', message: '', retryable: false } } }, { body: { category: { ...CATEGORY_LIST.categories[0], name: 'C' } } });

        const { result } = renderReaderLibrary();
        let first: Promise<unknown> = Promise.resolve();
        let second: Promise<unknown> = Promise.resolve();

        act(() => {
            first = result.current.categories.rename(design(result.current), 'B');
        });
        await waitFor(() => expect(design(result.current).name).toBe('B'));
        act(() => {
            second = result.current.categories.rename(design(result.current), 'C');
        });
        await act(async () => api.release());

        expect(await first).toBeUndefined();
        await act(async () => void (await second));
        await waitFor(() => expect(design(result.current).name).toBe('C'));
    });

    test("a saved rename overtaken by a refused one still keeps the server's slug", async () => {
        const saved = { ...CATEGORY_LIST.categories[0], name: 'B', slug: 'b' };

        api.answer('PATCH', '/api/categories/design', { held: true, body: { category: saved } }, { held: true, status: 409, body: { error: { code: 'category_name_taken', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();

        act(() => void result.current.categories.rename(design(result.current), 'B'));
        await waitFor(() => expect(design(result.current).name).toBe('B'));
        act(() => void result.current.categories.rename(design(result.current), 'C'));
        await waitFor(() => expect(design(result.current).name).toBe('C'));
        await act(async () => api.release());
        await waitFor(() => expect(api.requests.filter((sent) => sent.method === 'PATCH')).toHaveLength(2));
        await act(async () => api.release());

        await waitFor(() => expect(design(result.current).slug).toBe('b'));
        expect(design(result.current).name).toBe('B');
    });

    test("a second rename of the same category waits for the first one's answer, so the newest slug is the one kept", async () => {
        const saved = (name: string, slug: string) => ({ held: true, body: { category: { ...CATEGORY_LIST.categories[0], name, slug } } });

        api.answer('PATCH', '/api/categories/design', saved('B', 'b'), saved('C', 'c'));

        const { result } = renderReaderLibrary();
        const renames = () => api.requests.filter((sent) => sent.method === 'PATCH');

        act(() => void result.current.categories.rename(design(result.current), 'B'));
        act(() => void result.current.categories.rename(design(result.current), 'C'));
        await waitFor(() => expect(design(result.current).name).toBe('C'));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
        expect(renames()).toHaveLength(1);

        await act(async () => api.release());
        await waitFor(() => expect(renames()).toHaveLength(2));
        await act(async () => api.release());

        await waitFor(() => expect(design(result.current).slug).toBe('c'));
        expect(design(result.current).name).toBe('C');
    });

    test('a rename refused by an ended session puts the name back and reopens nothing', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();
        let problem: unknown = 'unset';

        await act(async () => {
            problem = await result.current.categories.rename(design(result.current), 'Craft');
        });

        expect(problem).toBeUndefined();
        await waitFor(() => expect(design(result.current).name).toBe('Design'));
    });

    test('checkName refuses a taken name without asking the server', () => {
        const { result } = renderReaderLibrary();

        expect(result.current.categories.checkName('film', 'design')).toMatchObject({ onField: true });
        // Only hidden characters: nothing visible to call it.
        expect(result.current.categories.checkName('\u200B', 'design')).toMatchObject({ onField: true });
        expect(result.current.categories.checkName('Craft', 'design')).toBeUndefined();
        expect(api.requests).toHaveLength(0);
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
    test('a list read in flight when a write starts never lands, and is made again after it', async () => {
        const recolored = { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, color: category.id === 'design' ? 'lemon' : category.color, unread: 40 })) };

        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST }, { body: recolored });
        api.answer('PATCH', '/api/categories/design', { body: { category: {} } });

        const { result, client } = renderReaderLibrary();

        act(() => void result.current.categories.reload());
        await act(async () => result.current.categories.recolor(design(result.current), 'lemon'));
        await act(async () => api.release());

        await waitFor(() => expect(design(result.current)).toMatchObject({ color: 'lemon', unread: 40 }));
        await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
    });

    test('a 401 on a write ends the session', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.categories.recolor(design(result.current), 'lemon'));

        await waitFor(() => expect(navigations).toEqual(['/signed-out?next=%2Fall']));
    });
});

describe('reading the list', () => {
    test('a return to the tab after 30 seconds reads the list again', async () => {
        const renamed = { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, name: `${category.name} (new)` })) };

        api.answer('GET', '/api/categories', { body: renamed });
        // A return to the tab reads every stale list.
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderReaderLibrary();

        setSystemTime(new Date(Date.now() + 31_000));
        act(() => {
            focusManager.setFocused(false);
            focusManager.setFocused(true);
        });

        await waitFor(() => expect(design(result.current).name).toBe('Design (new)'));
    });

    test("a list the server couldn't read is asked for at once and shows when it comes", async () => {
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary({ categories: null, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
        const statuses = [result.current.categories.state.status];

        await waitFor(() => {
            statuses.push(result.current.categories.state.status);
            expect(result.current.categories.state.status).toBe('ready');
        });
        expect(statuses[0]).toBe('loading');
        expect(statuses).not.toContain('error');
    });

    test("a write while the list's first read is on its way leaves that read alone", async () => {
        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
        api.answer('POST', '/api/items/mark-all-read', { status: 503, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        const { result } = renderReaderLibrary({ categories: null, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        await waitFor(() => expect(api.requests).toHaveLength(1));
        await act(async () => result.current.markAllRead({ kind: 'feed', id: 'f-css' }, 'CSS-Tricks'));
        await act(async () => api.release());

        await waitFor(() => expect(result.current.categories.state.status).toBe('ready'));
    });

    test('a list that still fails ends in the error the panel offers a retry for', async () => {
        api.answer('GET', '/api/categories', { status: 404, body: { error: { code: 'not_found', message: '', retryable: false } } });

        const { result } = renderReaderLibrary({ categories: null, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        await waitFor(() => expect(result.current.categories.state.status).toBe('error'));
    });
});
