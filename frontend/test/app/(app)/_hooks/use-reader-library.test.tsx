// The sidebar and Settings each call the library: one cache and one feedback store join them, so a delete in either
// joins the same toast, and a rename in one shows in the other.

import { withDom } from '../../../helpers/dom';
import type { CategoriesUndo, ItemCountsResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { ITEM_COUNTS_KEY, ITEMS_KEY } from '../../../../src/lib/query/keys';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, found, recordingFocus, SUBSCRIPTION_LIST, PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
});

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
            </FeedbackProvider>
        </ReaderSession>
    );
}

// One library, as the shell makes it; each view binds its own focus, as the sidebar and Settings do.
function renderTwoViews() {
    const sidebarFocus = recordingFocus();
    const settingsFocus = recordingFocus();
    const rendered = renderHook(
        () => {
            const { library, shared } = useReaderLibrary(sidebarFocus.focus);

            return { sidebar: library, settings: shared.withFocus(settingsFocus.focus), feedback: useFeedbackStore() };
        },
        { wrapper: Session },
    );

    return { ...rendered, sidebarFocus: sidebarFocus.calls, settingsFocus: settingsFocus.calls };
}

function undoFor(id: string): { undo: CategoriesUndo } {
    const category = found(CATEGORY_LIST.categories.find((entry) => entry.id === id));

    return { undo: { deleted: [{ category: { ...category, createdAt: '2026-11-01T00:00:00.000Z' }, feedIds: [] }] } as unknown as CategoriesUndo };
}

describe('useReaderLibrary in two views', () => {
    test('a delete in Settings joins the sidebar\'s delete toast', async () => {
        api.answer('POST', '/api/categories/delete', { body: undoFor('design') }, { body: undoFor('film') });

        const { result } = renderTwoViews();
        const design = found(CATEGORY_LIST.categories[0]);
        const film = found(CATEGORY_LIST.categories[1]);

        await act(async () => void (await result.current.sidebar.categories.remove([design])));
        await act(async () => void (await result.current.settings.categories.remove([film])));

        expect(result.current.feedback.getState().queue.shown?.name).toBe('Design and Film');
    });

    test("an Undo in Settings sends focus to Settings' rows, not the sidebar's", async () => {
        api.answer('POST', '/api/categories/delete', { body: undoFor('film') });
        api.answer('POST', '/api/categories/restore', { body: { categories: CATEGORY_LIST.categories, failed: [] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result, sidebarFocus, settingsFocus } = renderTwoViews();

        await act(async () => void (await result.current.settings.categories.remove([found(CATEGORY_LIST.categories[1])])));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());

        await waitFor(() => expect(settingsFocus).toEqual(['categories:film']));
        expect(sidebarFocus).toEqual([]);
    });

    test('a rename in the sidebar shows in Settings', async () => {
        api.answer('PATCH', '/api/categories/design', { body: { category: { ...CATEGORY_LIST.categories[0], name: 'Craft' } } });

        const { result } = renderTwoViews();

        await act(async () => void (await result.current.sidebar.categories.rename(found(CATEGORY_LIST.categories[0]), 'Craft')));

        await waitFor(() => expect(result.current.settings.categories.state.categories[0]?.name).toBe('Craft'));
    });
});

describe('useReaderLibrary keeps the article lists in step', () => {
    function renderLibrary() {
        return renderHook(() => ({ library: useReaderLibrary(recordingFocus().focus).library, client: useQueryClient() }), { wrapper: Session });
    }

    test('mark all as read takes the counts from its answer, reading nothing again', async () => {
        api.answer('POST', '/api/items/mark-all-read', { body: { asOf: '2026-12-01T00:00:00.000Z', undo: null, counts: { feeds: [{ feedId: 'f-css', categoryId: 'design', items: 5, unread: 0 }] } } });

        const { result } = renderLibrary();

        await act(async () => void (await result.current.library.markAllRead({ kind: 'category', id: 'design' }, 'Design')));

        await waitFor(() => expect(result.current.library.categories.state.categories[0]?.unread).toBe(1));
        expect(api.requests.filter((request) => request.method === 'GET')).toEqual([]);
    });

    test('a move makes the counts and every article list read again', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 });

        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderLibrary();

        result.current.client.setQueryData(ITEM_COUNTS_KEY, { total: { items: 1, unread: 1 }, categories: [], feeds: [] });
        result.current.client.setQueryData([...ITEMS_KEY, 'feed', 'f1'], { pages: [], pageParams: [] });
        await act(async () => void (await result.current.library.subscriptions.move([found(SUBSCRIPTION_LIST.subscriptions[0])], 'film')));

        await waitFor(() => expect(result.current.client.isFetching()).toBe(0));
        expect(result.current.client.getQueryData<ItemCountsResponse>(ITEM_COUNTS_KEY)).toEqual(CATEGORY_LIST.counts);
        expect(result.current.client.getQueryState([...ITEMS_KEY, 'feed', 'f1'])?.isInvalidated).toBe(true);
    });
});

describe('useReaderLibrary tells the shell when an Undo brings back a page', () => {
    function renderLibrary() {
        return renderHook(() => ({ library: useReaderLibrary(recordingFocus().focus).library, feedback: useFeedbackStore() }), { wrapper: Session });
    }

    const subscriptionUndo = { undo: { subscriptions: [], readMarks: [] } };

    test('Undo of an unsubscribe calls onRestored with the feed page', async () => {
        const feed = found(SUBSCRIPTION_LIST.subscriptions[0]);
        const restored: string[] = [];

        api.answer('POST', '/api/subscriptions/delete', { body: subscriptionUndo });
        api.answer('POST', '/api/subscriptions/restore', { body: { subscriptions: [feed], failed: [] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST }, { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderLibrary();

        await act(async () => void (await result.current.library.subscriptions.unsubscribe([feed], (href) => restored.push(href))));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());

        await waitFor(() => expect(restored).toEqual(['/feed/f-css']));
    });

    test('a refused Undo of an unsubscribe does not call onRestored', async () => {
        const feed = found(SUBSCRIPTION_LIST.subscriptions[0]);
        const restored: string[] = [];

        api.answer('POST', '/api/subscriptions/delete', { body: subscriptionUndo });
        api.answer('POST', '/api/subscriptions/restore', { body: { subscriptions: [], failed: [{ id: feed.id, code: 'conflict' }] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST }, { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderLibrary();

        await act(async () => void (await result.current.library.subscriptions.unsubscribe([feed], (href) => restored.push(href))));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());

        await waitFor(() => expect(result.current.feedback.getState().queue.shown?.lead).toBe('Couldn’t restore'));
        expect(restored).toEqual([]);
    });

    test('Undo of a category delete calls onRestored with the category page', async () => {
        const restored: string[] = [];

        api.answer('POST', '/api/categories/delete', { body: undoFor('design') });
        api.answer('POST', '/api/categories/restore', { body: { categories: CATEGORY_LIST.categories, failed: [] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderLibrary();

        await act(async () => void (await result.current.library.categories.remove([found(CATEGORY_LIST.categories[0])], (href) => restored.push(href))));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());

        await waitFor(() => expect(restored).toEqual(['/category/design']));
    });

    test('a refused Undo of a category delete does not call onRestored', async () => {
        const restored: string[] = [];

        api.answer('POST', '/api/categories/delete', { body: undoFor('design') });
        api.answer('POST', '/api/categories/restore', { body: { categories: [], failed: [{ id: 'design', code: 'conflict' }] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = renderLibrary();

        await act(async () => void (await result.current.library.categories.remove([found(CATEGORY_LIST.categories[0])], (href) => restored.push(href))));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());

        await waitFor(() => expect(result.current.feedback.getState().queue.shown?.lead).toBe('Couldn’t restore'));
        expect(restored).toEqual([]);
    });

    test('a failed restore request does not call onRestored', async () => {
        const feed = found(SUBSCRIPTION_LIST.subscriptions[0]);
        const restored: string[] = [];

        api.answer('POST', '/api/subscriptions/delete', { body: subscriptionUndo });
        api.answer('POST', '/api/subscriptions/restore', { status: 500, body: {} });
        api.answer('POST', '/api/categories/delete', { body: undoFor('design') });
        api.answer('POST', '/api/categories/restore', { status: 500, body: {} });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST }, { body: CATEGORY_LIST }, { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST }, { body: SUBSCRIPTION_LIST });

        const { result } = renderLibrary();

        await act(async () => void (await result.current.library.subscriptions.unsubscribe([feed], (href) => restored.push(href))));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());
        await waitFor(() => expect(result.current.feedback.getState().queue.shown?.lead).toBe('Couldn’t restore'));

        await act(async () => void (await result.current.library.categories.remove([found(CATEGORY_LIST.categories[0])], (href) => restored.push(href))));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());
        await waitFor(() => expect(result.current.feedback.getState().queue.shown?.lead).toBe('Couldn’t restore'));

        expect(restored).toEqual([]);
    });
});
