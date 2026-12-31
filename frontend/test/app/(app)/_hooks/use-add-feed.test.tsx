// The shell's add-feed dialog: each open starts afresh, and closing it shows what was added in the sidebar.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import type { ComponentProps, ReactElement } from 'react';
import * as addFeed from '../../../../src/app/(app)/_components/add-feed';
import type { AddFeedDialog } from '../../../../src/app/(app)/_components/add-feed-dialog';
import { useAddFeed } from '../../../../src/app/(app)/_hooks/use-add-feed';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { useSidebarStore } from '../../../../src/app/(app)/_lib/sidebar-store';
import { useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, ReaderScreen, recordingFocus } from '../../../helpers/reader';

withDom();

let api: ApiStub;

// Its first load takes longer than an open waits for here.
beforeAll(() => addFeed.loadAddFeedDialog());

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    Reflect.deleteProperty(navigator, 'onLine');
    document.body.replaceChildren();
    api.restore();
});

function renderAddFeed() {
    const { result } = renderHook(() => {
        const library = useReaderLibrary(recordingFocus().focus).library;

        return { ...useAddFeed(library), library, sidebar: useSidebarStore(), feedback: useFeedbackStore() };
    }, { wrapper: ReaderScreen });

    return {
        result,
        open: (options?: Parameters<typeof result.current.openAddFeed>[0]) => act(async () => result.current.openAddFeed(options)),
        dialog: () => result.current.addFeedDialog as ReactElement<ComponentProps<typeof AddFeedDialog>> | null,
    };
}

describe('useAddFeed', () => {
    test('opens where it was asked to, and afresh each time', async () => {
        const { open, dialog } = renderAddFeed();

        expect(dialog()).toBeNull();
        await open({ categoryId: 'film', address: 'nasa.gov' });
        expect(dialog()?.props).toMatchObject({ categoryId: 'film', startAddress: 'nasa.gov' });

        const first = dialog()?.key;

        await open();
        expect(dialog()?.props.startAddress).toBeUndefined();
        expect(dialog()?.key).not.toBe(first);
    });

    test.each([
        { online: false, message: 'You’re offline. Reconnect, then try again.' },
        { online: true, message: 'Refresh the page, then try again.' },
    ])('without its code (online: $online) a message says so, and Try Again opens it as asked', async ({ online, message }) => {
        const { result, open, dialog } = renderAddFeed();
        const load = spyOn(addFeed, 'loadAddFeedDialog').mockRejectedValueOnce(new Error('Failed to load chunk'));

        Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });

        await open({ categoryId: 'film' });

        const toast = result.current.feedback.getState().queue.shown;

        expect(dialog()).toBeNull();
        expect(toast).toMatchObject({ tone: 'error', lead: 'Couldn’t open Add Feed', message });

        await act(async () => toast?.onRetry?.());
        expect(dialog()?.props.categoryId).toBe('film');
        expect(result.current.feedback.getState().queue.shown).toBeNull();
        load.mockRestore();
    });

    test('closes, opens the categories of what was added and says so on its rows', async () => {
        const { result, open, dialog } = renderAddFeed();

        await open();
        act(() => dialog()?.props.onClosed([{ feedId: 'f-new', categoryId: 'film' }, { feedId: 'f-loose', categoryId: null }]));

        const { expanded, saved } = result.current.sidebar.getState();

        expect(dialog()).toBeNull();
        expect([...expanded]).toEqual(['film', 'uncategorized']);
        expect(saved).toMatchObject({ id: 'f-new', word: 'Added', others: ['f-loose'] });
    });

    test('closed without adding anything, no row says a thing', async () => {
        const { result, open, dialog } = renderAddFeed();

        await open();
        act(() => dialog()?.props.onClosed([]));

        expect(dialog()).toBeNull();
        expect(result.current.sidebar.getState().saved).toBeNull();
    });

    test('the broken feed a new one replaces is unsubscribed', async () => {
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });

        const { result, open, dialog } = renderAddFeed();

        await open();
        act(() => dialog()?.props.onClosed([], { oldSubscriptionId: 's-css', newFeedId: 'f-ux', isReading: true }));

        await waitFor(() => expect(api.requests.map((request) => request.path)).toContain('/api/categories'));
        expect(result.current.library.subscriptions.state.subscriptions.map((feed) => feed.id)).toEqual(['s-ux', 's-misc']);
    });

    test('focus goes to the page’s heading only when the button that opened it has gone', async () => {
        const { open, dialog } = renderAddFeed();
        const main = document.createElement('main');

        main.innerHTML = '<h1 tabindex="-1">Design</h1><button>Add Feed</button>';
        document.body.append(main);

        const nextFrame = () => act(async () => void (await new Promise((resolve) => requestAnimationFrame(resolve))));

        main.querySelector('button')?.focus();
        await open();
        act(() => dialog()?.props.onClosed([]));
        await nextFrame();
        expect(document.activeElement?.tagName).toBe('BUTTON');

        main.querySelector('button')?.remove();
        await open();
        act(() => dialog()?.props.onClosed([]));
        await nextFrame();
        expect(document.activeElement?.tagName).toBe('H1');
    });
});
