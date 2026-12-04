// "Mark all as read" as the shell uses it: counts read again on success, Undo when the server offers one.

import { withDom } from '../../../helpers/dom';
import type { MarkAllReadResponse, ReadUndo } from '@frontpage/shared';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, renderReaderLibrary, shownToast } from '../../../helpers/reader';

const MARKED: MarkAllReadResponse = { asOf: '2026-12-03T10:00:00.000Z', undo: { asOf: '2026-12-03T10:00:00.000Z', cutoffs: [], marks: [] } as unknown as ReadUndo, counts: { feeds: [] } };

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

describe('markAllRead', () => {
    test('reads the counts again and offers Undo', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: MARKED });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.markAllRead({ category: 'design' }, 'Design'));

        await waitFor(() => expect(api.requests.some((request) => request.method === 'GET' && request.path === '/api/categories')).toBeTrue());
        expect(shownToast()).toMatchObject({ lead: 'Marked as read', message: 'Everything in Design.' });
        expect(shownToast()?.onUndo).toBeFunction();
    });

    test('a change too big to undo has no Undo', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: { ...MARKED, undo: null } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.markAllRead({ category: 'design' }, 'Design'));

        expect(shownToast()?.message).toBe('Everything in Design. This one was too big to undo.');
        expect(shownToast()?.onUndo).toBeUndefined();
    });

    test('a failure offers Try again', async () => {
        api.answer('POST', '/api/items/mark-all-read', { status: 503, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.markAllRead({ feed: 'f-css' }, 'CSS-Tricks'));

        expect(shownToast()).toMatchObject({ tone: 'error', lead: "Couldn't mark as read", message: "CSS-Tricks. That's a hiccup on our side. Try again in a moment." });
        expect(shownToast()?.onRetry).toBeFunction();
    });
});

describe('counts', () => {
    test('a categories read already on its way never brings back the counts from before', async () => {
        const before = { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, unread: 99 })) };
        const after = { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, unread: 0 })) };

        api.answer('GET', '/api/categories', { held: true, body: before }, { body: after });
        api.answer('POST', '/api/items/mark-all-read', { held: true, body: MARKED });

        const { result, client } = renderReaderLibrary();
        const unread = () => result.current.categories.state.categories.map((category) => category.unread);

        act(() => void result.current.categories.reload());
        await waitFor(() => expect(api.requests).toHaveLength(1));
        act(() => void result.current.markAllRead({ category: 'design' }, 'Design'));
        // The old read answers while mark-all is still saving.
        await act(async () => api.release('/api/categories'));
        await waitFor(() => expect(client.isFetching()).toBe(0));
        expect(unread()).not.toContain(99);

        await act(async () => api.release('/api/items/mark-all-read'));
        await waitFor(() => expect(unread()).toEqual([0, 0]));
    });
});
