// "Mark N as read": worded with the sidebar's count, at once on a list, asking first on All items, hidden at 0.

import { withDom } from '../../../helpers/dom';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { MarkAllRead } from '../../../../src/app/(app)/_components/mark-all-read';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';
import { CATEGORY_LIST, SUBSCRIPTION_LIST, PREFERENCES } from '../../../helpers/reader';

withDom();

let client: QueryClient;
let read: ReadActionsStub;

beforeEach(() => {
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
    read = stubReadActions();
});

function show(scope: ItemScope, name: string) {
    return render(
        <QueryClientProvider client={client}>
            <ReadActionsContext value={read.actions}>
                <main>
                    <h1 tabIndex={-1}>{name}</h1>
                    <MarkAllRead scope={scope} name={name} />
                </main>
            </ReadActionsContext>
        </QueryClientProvider>,
    );
}

describe('MarkAllRead', () => {
    test('the count is exact, never capped as the sidebar pills are', () => {
        client.setQueryData(['categories'], { ...CATEGORY_LIST, unreadTotal: 250 });
        show({ kind: 'all' }, 'All items');

        expect(screen.getByRole('button', { name: /^Mark 250 as read/ })).toBeTruthy();
    });

    test("once marked, focus goes to the page's title rather than falling to the body", async () => {
        show({ kind: 'category', id: 'design' }, 'Design');

        const button = screen.getByRole('button', { name: /^Mark 3 as read/ });

        button.focus();
        await act(async () => button.click());

        await waitFor(() => expect(document.activeElement === screen.getByRole('heading', { name: 'Design' })).toBe(true));
        expect(read.markedAll[0]?.name).toBe('Design');
    });

    test("a category marks at once, worded with the sidebar's count", () => {
        show({ kind: 'category', id: 'design' }, 'Design');

        fireEvent.click(screen.getByRole('button', { name: /^Mark 3 as read/ }));

        expect(read.markedAll).toEqual([{ scope: { kind: 'category', id: 'design' }, name: 'Design' }]);
    });

    test('All items asks first, and marks only on confirm', () => {
        show({ kind: 'all' }, 'All items');

        fireEvent.click(screen.getByRole('button', { name: /^Mark 4 as read/ }));
        expect(read.markedAll).toEqual([]);
        expect(screen.getByRole('heading', { name: 'Mark all 4 unread articles as read?', hidden: true }).textContent).toBe('Mark all 4 unread articles as read?');

        // Nothing is lost (Undo follows), so its confirm is the primary button, not the red one kept for deletes.
        expect(screen.getByRole('button', { name: 'Mark as read', hidden: true }).className).not.toContain('error');
        fireEvent.click(screen.getByRole('button', { name: 'Mark as read', hidden: true }));

        expect(read.markedAll).toEqual([{ scope: { kind: 'all' }, name: 'All items' }]);
    });

    test('with nothing unread it keeps its place but is hidden from everyone', () => {
        show({ kind: 'category', id: 'film' }, 'Film');

        expect(screen.queryByRole('button') === null).toBe(true);
    });
});
