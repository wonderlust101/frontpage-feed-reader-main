// The sidebar and Settings each call the library: one cache and one feedback store join them, so a delete in either
// joins the same toast, and a rename in one shows in the other.

import { withDom } from '../../../helpers/dom';
import type { CategoriesUndo } from '@frontpage/shared';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/user/_components/reader-session';
import { useReaderLibrary } from '../../../../src/app/user/_hooks/use-reader-library';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, found, recordingFocus, SUBSCRIPTION_LIST } from '../../../helpers/reader';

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
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST }}>
            <FeedbackProvider>{children}</FeedbackProvider>
        </ReaderSession>
    );
}

// Each view hands the library its own focus, as the sidebar and Settings do.
function renderTwoViews() {
    const sidebarFocus = recordingFocus();
    const settingsFocus = recordingFocus();
    const rendered = renderHook(
        () => ({
            sidebar: useReaderLibrary({ focus: sidebarFocus.focus }),
            settings: useReaderLibrary({ focus: settingsFocus.focus }),
            feedback: useFeedbackStore(),
        }),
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

        expect(result.current.feedback.getState().queue.shown?.message).toBe('Design and Film.');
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
