// The shell's add-feed dialog: each open starts afresh, and closing it shows what was added in the sidebar.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ComponentProps, ReactElement } from 'react';
import type { AddFeedDialog } from '../../../../src/app/(app)/_components/add-feed-dialog';
import { useAddFeed } from '../../../../src/app/(app)/_hooks/use-add-feed';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { useSidebarStore } from '../../../../src/app/(app)/_lib/sidebar-store';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, ReaderScreen, recordingFocus } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    document.body.replaceChildren();
    api.restore();
});

function renderAddFeed() {
    const { result } = renderHook(() => {
        const library = useReaderLibrary(recordingFocus().focus).library;

        return { ...useAddFeed(library), library, sidebar: useSidebarStore() };
    }, { wrapper: ReaderScreen });

    return {
        result,
        open: (options?: Parameters<typeof result.current.openAddFeed>[0]) => act(() => result.current.openAddFeed(options)),
        dialog: () => result.current.addFeedDialog as ReactElement<ComponentProps<typeof AddFeedDialog>> | null,
    };
}

describe('useAddFeed', () => {
    test('opens where it was asked to, and afresh each time', () => {
        const { open, dialog } = renderAddFeed();

        expect(dialog()).toBeNull();
        open({ categoryId: 'film', address: 'nasa.gov' });
        expect(dialog()?.props).toMatchObject({ categoryId: 'film', startAddress: 'nasa.gov' });

        const first = dialog()?.key;

        open();
        expect(dialog()?.props.startAddress).toBeUndefined();
        expect(dialog()?.key).not.toBe(first);
    });

    test('closes, opens the categories of what was added and says so on its rows', () => {
        const { result, open, dialog } = renderAddFeed();

        open();
        act(() => dialog()?.props.onClosed([{ feedId: 'f-new', categoryId: 'film' }, { feedId: 'f-loose', categoryId: null }]));

        const { expanded, saved } = result.current.sidebar.getState();

        expect(dialog()).toBeNull();
        expect([...expanded]).toEqual(['film', 'uncategorized']);
        expect(saved).toMatchObject({ id: 'f-new', word: 'Added', others: ['f-loose'] });
    });

    test('closed without adding anything, no row says a thing', () => {
        const { result, open, dialog } = renderAddFeed();

        open();
        act(() => dialog()?.props.onClosed([]));

        expect(dialog()).toBeNull();
        expect(result.current.sidebar.getState().saved).toBeNull();
    });

    test('the broken feed a new one replaces is unsubscribed', async () => {
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });

        const { result, open, dialog } = renderAddFeed();

        open();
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
        open();
        act(() => dialog()?.props.onClosed([]));
        await nextFrame();
        expect(document.activeElement?.tagName).toBe('BUTTON');

        main.querySelector('button')?.remove();
        open();
        act(() => dialog()?.props.onClosed([]));
        await nextFrame();
        expect(document.activeElement?.tagName).toBe('H1');
    });
});
