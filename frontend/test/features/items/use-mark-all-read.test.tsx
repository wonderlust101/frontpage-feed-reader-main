// "Mark all as read" as the shell uses it: counts read again on success, Undo when the server offers one.

import { withDom } from '../../helpers/dom';
import type { MarkAllReadResponse, ReadUndo } from '@frontpage/shared';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';
import { CATEGORY_LIST, renderReaderLibrary, shownToast } from '../../helpers/reader';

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
        expect(shownToast(result.current)).toMatchObject({ lead: 'Marked as read', message: 'Everything in Design.' });
        expect(shownToast(result.current)?.onUndo).toBeFunction();
    });

    test('a change too big to undo has no Undo', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: { ...MARKED, undo: null } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.markAllRead({ category: 'design' }, 'Design'));

        expect(shownToast(result.current)?.message).toBe('Everything in Design. This one was too big to undo.');
        expect(shownToast(result.current)?.onUndo).toBeUndefined();
    });

    test('a failure offers Try again', async () => {
        api.answer('POST', '/api/items/mark-all-read', { status: 503, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.markAllRead({ feed: 'f-css' }, 'CSS-Tricks'));

        expect(shownToast(result.current)).toMatchObject({ tone: 'error', lead: "Couldn't mark as read" });
        expect(shownToast(result.current)?.onRetry).toBeFunction();
    });
});
