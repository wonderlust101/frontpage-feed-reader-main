// PageMenu: the "⋯" on a list page's title row: each kind of page's items in order, run through the shell's own flows.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CategoryListResponse } from '@frontpage/shared';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { PageMenu } from '../../../../src/app/user/_components/page-menu';
import { ReaderSession } from '../../../../src/app/user/_components/reader-session';
import { ReadActionsContext } from '../../../../src/app/user/_lib/shared-library';
import { SidebarStoreProvider, useSidebarStore } from '../../../../src/app/user/_lib/sidebar-store';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import type { RowAction } from '../../../../src/components/ui/row-actions';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';
import { CATEGORY_LIST, SharedLibrary, SUBSCRIPTION_LIST, PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;
let read: ReadActionsStub;
let sidebar: ReturnType<typeof useSidebarStore> | undefined;

beforeEach(() => {
    api = stubApi();
    read = stubReadActions();
});

afterEach(() => api.restore());

function Probe() {
    const store = useSidebarStore();

    useEffect(() => {
        sidebar = store;
    });

    return null;
}

function show(scope: ItemScope, title: string, categories: CategoryListResponse | null = CATEGORY_LIST, extraGroups?: RowAction[][]) {
    return render(
        <ReaderSession lists={{ categories, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/user', openCategory: null }}>
                    <SharedLibrary>
                        <ReadActionsContext value={read.actions}>
                            <Probe />
                            <PageMenu scope={scope} title={title} onRename={() => {}} extraGroups={extraGroups} />
                        </ReadActionsContext>
                    </SharedLibrary>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

function open(title: string) {
    act(() => screen.getByRole('button', { name: `Actions for ${title}` }).click());
}

// Every item, the layout's radios among them.
function labels() {
    return [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((entry) => entry.textContent);
}

describe('PageMenu', () => {
    test('a category: Mark all as read, Pin, Rename, Change color, then Delete', () => {
        show({ kind: 'category', id: 'design' }, 'Design');
        open('Design');

        expect(labels()).toEqual(['Mark all as read', 'Pin to top', 'Rename', 'Change color', 'Delete category…']);
    });

    test('the Layout group sits after Change color and before Delete category', () => {
        const list: Extract<RowAction, { kind: 'item' }> = { kind: 'item', key: 'list', label: 'List', current: true, onSelect: () => {} };
        const layout: RowAction = { kind: 'choices', key: 'layout', label: 'Layout', sheetLabel: 'Layout for Design', items: [list] };

        show({ kind: 'category', id: 'design' }, 'Design', CATEGORY_LIST, [[layout]]);
        open('Design');

        expect(labels()).toEqual(['Mark all as read', 'Pin to top', 'Rename', 'Change color', 'List', 'Delete category…']);
    });

    test('a feed has Move to category and Unsubscribe, with no Change color or Delete', () => {
        show({ kind: 'feed', id: 'f-css' }, 'CSS-Tricks');
        open('CSS-Tricks');

        expect(labels()).toEqual(['Mark all as read', 'Pin to top', 'Rename', 'Move to category', 'Unsubscribe…']);
    });

    test('Uncategorized and All items have only Mark all as read', () => {
        const { unmount } = show({ kind: 'category', id: 'uncategorized' }, 'Uncategorized');

        open('Uncategorized');
        expect(labels()).toEqual(['Mark all as read']);
        unmount();

        show({ kind: 'all' }, 'All items');
        open('All items');
        expect(labels()).toEqual(['Mark all as read']);
    });

    test('Mark all as read on All items asks first', () => {
        show({ kind: 'all' }, 'All items');
        open('All items');
        act(() => screen.getByRole('menuitem', { name: 'Mark all as read' }).click());

        expect(read.markedAll).toEqual([]);
        expect(screen.getByRole('heading', { name: 'Mark all 4 articles as read?', hidden: true })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Mark as read', hidden: true }));
        expect(read.markedAll).toEqual([{ scope: { kind: 'all' }, name: 'All items' }]);
    });

    test('Mark all as read on a category marks at once', () => {
        show({ kind: 'category', id: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Mark all as read' }).click());

        expect(read.markedAll).toEqual([{ scope: { kind: 'category', id: 'design' }, name: 'Design' }]);
    });

    test('with nothing unread, the item is a dimmed "Nothing unread" that marks nothing', () => {
        show({ kind: 'category', id: 'film' }, 'Film');
        open('Film');

        const item = screen.getByRole('menuitem', { name: 'Nothing unread' });

        expect(item.getAttribute('aria-disabled')).toBe('true');
        act(() => item.click());
        expect(read.markedAll).toEqual([]);
    });

    test('All items with nothing unread: "Nothing unread", dimmed, and no confirm opens', () => {
        show({ kind: 'all' }, 'All items', { ...CATEGORY_LIST, unreadTotal: 0 });
        open('All items');

        const item = screen.getByRole('menuitem', { name: 'Nothing unread' });

        expect(item.getAttribute('aria-disabled')).toBe('true');
        act(() => item.click());
        expect(document.querySelector('dialog')?.open).toBe(false);
        expect(read.markedAll).toEqual([]);
    });

    test('before the unread counts arrive, the item still offers Mark all as read', () => {
        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
        show({ kind: 'category', id: 'design' }, 'Design', null);
        open('Design');

        expect(screen.getByRole('menuitem', { name: 'Mark all as read' }).getAttribute('aria-disabled')).toBeNull();
        api.release();
    });

    test('All items before the counts arrive: Mark all as read, a confirm with no count, and confirming marks', () => {
        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
        show({ kind: 'all' }, 'All items', null);
        open('All items');

        const item = screen.getByRole('menuitem', { name: 'Mark all as read' });

        expect(item.getAttribute('aria-disabled')).toBeNull();
        act(() => item.click());
        expect(screen.getByRole('heading', { name: 'Mark all articles as read?', hidden: true })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Mark as read', hidden: true }));
        expect(read.markedAll).toEqual([{ scope: { kind: 'all' }, name: 'All items' }]);
        api.release();
    });

    test('Change color › Leaf recolours the category through the library', async () => {
        api.answer('PATCH', '/api/categories/design', { body: { category: { id: 'design', name: 'Design', color: 'leaf', position: 0, pinPosition: null } } });
        show({ kind: 'category', id: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Change color' }).click());
        fireEvent.click(screen.getByRole('radio', { name: 'Leaf' }));
        fireEvent.keyDown(screen.getByRole('radio', { name: 'Leaf' }), { key: 'Enter' });

        await waitFor(() => expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({ color: 'leaf' }));
    });

    test('Pin toggles', async () => {
        api.answer('POST', '/api/pins', { body: {} });
        show({ kind: 'category', id: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Pin to top' }).click());

        await waitFor(() => expect(api.requests.find((request) => request.path === '/api/pins')?.body).toEqual({ pins: [{ type: 'category', id: 'design' }] }));
    });

    test('Unsubscribe opens the sidebar confirm for that feed; Delete the category one', () => {
        const { unmount } = show({ kind: 'feed', id: 'f-css' }, 'CSS-Tricks');

        open('CSS-Tricks');
        act(() => screen.getByRole('menuitem', { name: 'Unsubscribe…' }).click());
        expect(sidebar?.getState().unsubscribing?.feedId).toBe('f-css');
        unmount();

        show({ kind: 'category', id: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Delete category…' }).click());
        expect(sidebar?.getState().deleting?.id).toBe('design');
    });
});
