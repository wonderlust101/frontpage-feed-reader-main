// PageMenu: the "⋯" on a list page's title row: each kind of page's items in order, run through the shell's own flows.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CategoryListResponse } from '@frontpage/shared';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { PageMenu } from '../../../../src/app/(app)/_components/page-menu';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { SidebarStoreProvider, useSidebarStore } from '../../../../src/app/(app)/_lib/sidebar-store';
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
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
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
    test('a category: Pin, Rename, Change color, then Delete', () => {
        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');
        open('Design');

        expect(labels()).toEqual(['Pin to Top', 'Rename', 'Change Color', 'Delete Category…']);
    });

    test('the Layout group sits after Change color and before Delete category', () => {
        const list: Extract<RowAction, { kind: 'item' }> = { kind: 'item', key: 'list', label: 'List', current: true, onSelect: () => {} };
        const layout: RowAction = { kind: 'choices', key: 'layout', label: 'Layout', items: [list] };

        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design', CATEGORY_LIST, [[layout]]);
        open('Design');

        expect(labels()).toEqual(['Pin to Top', 'Rename', 'Change Color', 'List', 'Delete Category…']);
    });

    test('a feed has Move to category and Unsubscribe, with no Change color or Delete', () => {
        show({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');
        open('CSS-Tricks');

        expect(labels()).toEqual(['Pin to Top', 'Rename', 'Move to Category', 'Unsubscribe…']);
    });

    test('Mark all as read stays on the header button, not in ⋯', () => {
        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');
        open('Design');

        expect(screen.queryByRole('menuitem', { name: 'Mark All as Read' })).toBeNull();
    });

    test('Uncategorized and All Items with no layout to offer have no ⋯', () => {
        const { unmount } = show({ kind: 'category', id: 'uncategorized', slug: 'uncategorized' }, 'Uncategorized');

        expect(screen.queryByRole('button', { name: 'Actions for Uncategorized' })).toBeNull();
        unmount();

        show({ kind: 'all' }, 'Front Page');
        expect(screen.queryByRole('button', { name: 'Actions for Front Page' })).toBeNull();
    });

    test('All Items with a layout group has just that group', () => {
        const list: Extract<RowAction, { kind: 'item' }> = { kind: 'item', key: 'list', label: 'List', current: true, onSelect: () => {} };

        show({ kind: 'all' }, 'Front Page', CATEGORY_LIST, [[{ kind: 'choices', key: 'layout', label: 'Layout', items: [list] }]]);
        open('Front Page');

        expect(labels()).toEqual(['List']);
    });

    test('Change color › Leaf recolours the category through the library', async () => {
        api.answer('PATCH', '/api/categories/design', { body: { category: { id: 'design', slug: 'design', name: 'Design', color: 'leaf', position: 0, pinPosition: null } } });
        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Change Color' }).click());
        fireEvent.click(screen.getByRole('radio', { name: 'Leaf' }));

        await waitFor(() => expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({ color: 'leaf' }));
    });

    test('Pin toggles', async () => {
        api.answer('POST', '/api/pins', { body: {} });
        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Pin to Top' }).click());

        await waitFor(() => expect(api.requests.find((request) => request.path === '/api/pins')?.body).toEqual({ pins: [{ type: 'category', id: 'design' }] }));

        api.answer('POST', '/api/pins/delete', { status: 204 });
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Unpin' }).click());

        await waitFor(() => expect(api.requests.at(-1)).toMatchObject({ path: '/api/pins/delete', body: { pins: [{ type: 'category', id: 'design' }] } }));
    });

    test('Unsubscribe opens the sidebar confirm for that feed; Delete the category one', () => {
        const { unmount } = show({ kind: 'feed', id: 'f-css', slug: 'f-css' }, 'CSS-Tricks');

        open('CSS-Tricks');
        act(() => screen.getByRole('menuitem', { name: 'Unsubscribe…' }).click());
        expect(sidebar?.getState().unsubscribing?.feedId).toBe('f-css');
        unmount();

        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');
        open('Design');
        act(() => screen.getByRole('menuitem', { name: 'Delete Category…' }).click());
        expect(sidebar?.getState().deleting?.id).toBe('design');
    });
});
