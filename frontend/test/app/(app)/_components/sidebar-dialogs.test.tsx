// SidebarDialogs: confirming Delete or Unsubscribe on the open page sends the reader home, and Undo returns them, but only
// the page they were sent away from routes, and only while they are still home.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { SidebarDialogs } from '../../../../src/app/(app)/_components/sidebar-dialogs';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { SidebarStoreProvider, useSidebarStore } from '../../../../src/app/(app)/_lib/sidebar-store';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { navigations, path, trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, found, recordingFocus, SUBSCRIPTION_LIST, PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;
let sidebar: ReturnType<typeof useSidebarStore> | undefined;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
    window.history.pushState({}, '', '/all');
});

afterEach(() => {
    api.restore();
    path.name = '/all';
});

function Dialogs() {
    const library = useReaderLibrary(recordingFocus().focus).library;
    const store = useSidebarStore();
    const toasts = useFeedbackStore();

    useEffect(() => {
        sidebar = store;
        feedback = toasts;
    });

    return <SidebarDialogs library={library} rows={{ categories: [], pinned: [], shownCategories: [] }} />;
}

function show() {
    return render(
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
                    <ReaderNavStoreProvider>
                        <Dialogs />
                    </ReaderNavStoreProvider>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

const feed = found(SUBSCRIPTION_LIST.subscriptions[0]);
const design = found(CATEGORY_LIST.categories[0]);

function answerUnsubscribe() {
    api.answer('POST', '/api/subscriptions/delete', { body: { undo: { subscriptions: [], readMarks: [] } } });
    api.answer('POST', '/api/subscriptions/restore', { body: { subscriptions: [feed], failed: [] } });
    api.answer('GET', '/api/categories', { body: CATEGORY_LIST }, { body: CATEGORY_LIST });
    api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST }, { body: SUBSCRIPTION_LIST });
}

function answerDelete() {
    api.answer('POST', '/api/categories/delete', { body: { undo: { deleted: [{ category: { ...design, createdAt: '2026-11-01T00:00:00.000Z' }, feedIds: [] }] } } });
    api.answer('POST', '/api/categories/restore', { body: { categories: [design], failed: [] } });
    api.answer('GET', '/api/categories', { body: CATEGORY_LIST }, { body: CATEGORY_LIST });
    api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST }, { body: SUBSCRIPTION_LIST });
}

async function confirm(open: () => void, label: string) {
    act(open);
    await act(async () => screen.getByRole('button', { name: label }).click());
}

const unsubscribeFrom = (subscription: typeof feed) => confirm(() => sidebar?.getState().actions.confirmUnsubscribe(subscription), 'Unsubscribe');
const deleteCategory = () => confirm(() => sidebar?.getState().actions.confirmDelete(design), 'Delete Category');
const undo = () => act(async () => feedback?.getState().queue.shown?.onUndo?.());

describe('SidebarDialogs focus', () => {
    // Next keeps a page the reader left in the document, hidden, where focus() does nothing.
    test('does not give the focus back to a button that no longer shows', async () => {
        answerUnsubscribe();
        path.name = '/feed/f-ux';
        show();

        const button = Object.assign(document.body.appendChild(document.createElement('button')), { checkVisibility: () => false });

        await confirm(() => sidebar?.getState().actions.confirmUnsubscribe(feed, button), 'Unsubscribe');
        await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));

        expect(document.activeElement).not.toBe(button);
        button.remove();
    });
});

// A button hidden with `visibility`, or in an inert bar, passes checkVisibility() and takes no focus.
describe('SidebarDialogs focus on a button that takes none', () => {
    for (const label of ['Unsubscribe', 'Cancel']) {
        test(`${label}: the focus goes to the page's title`, async () => {
            answerUnsubscribe();
            path.name = '/feed/f-ux';
            show();

            const main = document.body.appendChild(document.createElement('main'));
            const heading = main.appendChild(Object.assign(document.createElement('h1'), { tabIndex: -1 }));
            // As a browser leaves it: the focus on nothing.
            const noFocus = () => (document.activeElement as HTMLElement | null)?.blur();
            const button = Object.assign(main.appendChild(document.createElement('button')), { checkVisibility: () => true, focus: noFocus });

            await confirm(() => sidebar?.getState().actions.confirmUnsubscribe(feed, button), label);

            await waitFor(() => expect(document.activeElement === heading).toBeTrue());
            main.remove();
        });
    }
});

describe('SidebarDialogs undo routing', () => {
    test('unsubscribing the open feed goes home, and Undo returns to its page while still home', async () => {
        answerUnsubscribe();
        path.name = '/feed/f-css';
        show();

        await unsubscribeFrom(feed);
        expect(navigations).toEqual(['/all']);

        await undo();
        await waitFor(() => expect(navigations).toEqual(['/all', '/feed/f-css']));
    });

    test('unsubscribing while reading one of its articles goes home too, and Undo returns to the article', async () => {
        answerUnsubscribe();
        path.name = '/feed/f-css/styling-scrollbars';
        show();

        await unsubscribeFrom(feed);
        expect(navigations).toEqual(['/all']);

        await undo();
        await waitFor(() => expect(navigations).toEqual(['/all', '/feed/f-css/styling-scrollbars']));
    });

    test('a feed whose address only starts the same is another feed', async () => {
        answerUnsubscribe();
        path.name = '/feed/f-css-weekly';
        show();

        await unsubscribeFrom(feed);
        expect(navigations).toEqual([]);
    });

    test('unsubscribing another feed does not route, nor does its Undo', async () => {
        answerUnsubscribe();
        path.name = '/feed/f-ux';
        show();

        await unsubscribeFrom(feed);
        await undo();

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/subscriptions/restore')).toBe(true));
        expect(navigations).toEqual([]);
    });

    test('Undo of the open feed does not route once the reader has moved on', async () => {
        answerUnsubscribe();
        path.name = '/feed/f-css';
        show();

        await unsubscribeFrom(feed);
        window.history.pushState({}, '', '/category/film');
        await undo();

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/subscriptions/restore')).toBe(true));
        expect(navigations).toEqual(['/all']);
    });

    test('deleting the open category goes home, and Undo returns to its page while still home', async () => {
        answerDelete();
        path.name = '/category/design';
        show();

        await deleteCategory();
        expect(navigations).toEqual(['/all']);

        await undo();
        await waitFor(() => expect(navigations).toEqual(['/all', '/category/design']));
    });

    test('deleting another category does not route, nor does its Undo', async () => {
        answerDelete();
        path.name = '/category/film';
        show();

        await deleteCategory();
        await undo();

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/categories/restore')).toBe(true));
        expect(navigations).toEqual([]);
    });

    test('Undo of the open category does not route once the reader has moved on', async () => {
        answerDelete();
        path.name = '/category/design';
        show();

        await deleteCategory();
        window.history.pushState({}, '', '/feed/f-ux');
        await undo();

        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/categories/restore')).toBe(true));
        expect(navigations).toEqual(['/all']);
    });
});
