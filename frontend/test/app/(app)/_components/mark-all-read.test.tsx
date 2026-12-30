// "Mark N as read": worded with the sidebar's count, at once on a list, asking first on All Items, hidden at 0.

import { withDom } from '../../../helpers/dom';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MarkAllRead } from '../../../../src/app/(app)/_components/mark-all-read';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { itemsQuery, type ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';
import { CATEGORY_LIST, SUBSCRIPTION_LIST, PREFERENCES, ReaderQueries } from '../../../helpers/reader';

withDom();

let client: QueryClient;
let read: ReadActionsStub;

beforeEach(() => {
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
    read = stubReadActions();
});

function show(scope: ItemScope, name: string, waiting?: number | null) {
    return render(
        <ReaderQueries client={client}>
            <ReadActionsContext value={read.actions}>
                <main>
                    <h1 tabIndex={-1}>{name}</h1>
                    <MarkAllRead scope={scope} name={name} waiting={waiting} />
                </main>
            </ReadActionsContext>
        </ReaderQueries>,
    );
}

describe('MarkAllRead', () => {
    // The guest shell works out the unread counts after mount; a page that hydrates after they land still paints the
    // server's hidden button first, then the count.
    test("a guest's button hydrates as the server drew it, even when the counts came in first", async () => {
        const guest = createQueryClient({ isGuest: true });
        const ui = (
            <QueryClientProvider client={guest}>
                <LibrarySourceContext value={GUEST_SOURCE}>
                    <ReadActionsContext value={read.actions}>
                        <MarkAllRead scope={{ kind: 'category', id: 'design', slug: 'design' }} name="Design" />
                    </ReadActionsContext>
                </LibrarySourceContext>
            </QueryClientProvider>
        );
        const container = document.createElement('div');

        guest.setQueryData(['categories'], { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((category) => ({ ...category, unread: 0 })) });
        container.innerHTML = renderToString(ui);
        document.body.append(container);
        guest.setQueryData(['categories'], CATEGORY_LIST);

        const mismatches: unknown[] = [];
        let root: Root | undefined;

        await act(async () => {
            root = hydrateRoot(container, ui, { onRecoverableError: (error) => mismatches.push(error) });
        });

        expect(mismatches).toEqual([]);
        expect(screen.getByRole('button', { name: /^Mark 3 as Read/ })).toBeTruthy();
        act(() => root?.unmount());
        container.remove();
    });

    test('a guest is asked about the Front Page and this device, as they follow no feeds', async () => {
        const guest = createQueryClient({ isGuest: true });

        guest.setQueryData(['categories'], CATEGORY_LIST);
        render(
            <QueryClientProvider client={guest}>
                <LibrarySourceContext value={GUEST_SOURCE}>
                    <ReadActionsContext value={read.actions}><MarkAllRead scope={{ kind: 'all' }} name="Front Page" /></ReadActionsContext>
                </LibrarySourceContext>
            </QueryClientProvider>,
        );
        fireEvent.click(await screen.findByRole('button', { name: /as Read/ }));

        expect(screen.getByText('Everything on the Front Page, on this device.')).toBeTruthy();
    });

    test('the count is exact, never capped as the sidebar pills are', () => {
        client.setQueryData(['categories'], { ...CATEGORY_LIST, unreadTotal: 250 });
        show({ kind: 'all' }, 'Front Page');

        expect(screen.getByRole('button', { name: /^Mark 250 as Read/ })).toBeTruthy();
    });

    test("once marked, focus goes to the page's title rather than falling to the body", async () => {
        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');

        const button = screen.getByRole('button', { name: /^Mark 3 as Read/ });

        button.focus();
        await act(async () => button.click());

        await waitFor(() => expect(document.activeElement === screen.getByRole('heading', { name: 'Design' })).toBe(true));
        expect(read.markedAll[0]?.name).toBe('Design');
    });

    test("a category marks at once, worded with the sidebar's count", () => {
        show({ kind: 'category', id: 'design', slug: 'design' }, 'Design');

        fireEvent.click(screen.getByRole('button', { name: /^Mark 3 as Read/ }));

        expect<unknown>(read.markedAll).toEqual([{ scope: { kind: 'category', id: 'design', slug: 'design' }, name: 'Design', marking: 3 }]);
    });

    // Behind the new articles button: marking leaves them unread, so the words leave them out.
    describe('with new articles waiting', () => {
        const DESIGN: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
        const button = () => document.querySelector('[data-mark-all-read]');

        test('it counts only what it will mark', () => {
            show(DESIGN, 'Design', 1);

            expect(button()?.querySelector('span')?.textContent).toBe('Mark 2 as Read');
            fireEvent.click(button()!);
            expect(read.markedAll[0]?.marking).toBe(2);
        });

        test('nothing but them unread: hidden, keeping its place', () => {
            show(DESIGN, 'Design', 3);

            expect(button()?.getAttribute('aria-hidden')).toBe('true');
        });

        test('how many is not known: no number', () => {
            show(DESIGN, 'Design', null);

            expect(button()?.textContent).toBe('Mark as ReadMark Read');
            fireEvent.click(button()!);
            expect(read.markedAll[0]?.marking).toBeNull();
        });

        test.each([
            [1, 'Mark 3 Unread Articles as Read?'],
            [null, 'Mark Unread Articles as Read?'],
        ])('Front Page (%p waiting) asks about the others, and says these stay', (waiting, title) => {
            show({ kind: 'all' }, 'Front Page', waiting);
            fireEvent.click(button()!);

            expect(screen.getByRole('dialog', { name: title })).toBeTruthy();
            expect(screen.getByText('In every feed you follow. New articles that aren’t on the page yet stay unread.')).toBeTruthy();
        });
    });

    test('All Items asks first, and marks only on confirm', () => {
        show({ kind: 'all' }, 'Front Page');

        // Always on the page, closed: found as a reader finds it, not with `hidden`, or the button could do nothing.
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /^Mark 4 as Read/ }));
        expect(read.markedAll).toEqual([]);

        const box = within(screen.getByRole('dialog', { name: 'Mark All 4 Unread Articles as Read?' }));

        // Nothing is lost (Undo follows), so its confirm is the primary button, not the red one kept for deletes.
        expect(box.getByRole('button', { name: 'Mark as Read' }).className).not.toContain('error');
        fireEvent.click(box.getByRole('button', { name: 'Mark as Read' }));

        expect(read.markedAll).toEqual([{ scope: { kind: 'all' }, name: 'Front Page', marking: 4 }]);
    });

    test('while the articles failed to load it is hidden, keeping its place', async () => {
        const items = itemsQuery({ kind: 'category', id: 'design' }, null);

        client.setDefaultOptions({ queries: { retry: false } });

        function List() {
            useQuery({ queryKey: items.queryKey, queryFn: () => Promise.reject(new Error('no answer')) });

            return null;
        }

        render(
            <ReaderQueries client={client}>
                <ReadActionsContext value={read.actions}>
                    <List />
                    <MarkAllRead scope={{ kind: 'category', id: 'design', slug: 'design' }} name="Design" />
                </ReadActionsContext>
            </ReaderQueries>,
        );

        await waitFor(() => expect(document.querySelector('[data-mark-all-read]')?.getAttribute('aria-hidden')).toBe('true'));
        expect(document.querySelector('[data-mark-all-read]')?.className.includes('invisible')).toBe(true);
    });

    test('with nothing unread it keeps its place but is hidden from everyone', () => {
        show({ kind: 'category', id: 'film', slug: 'film' }, 'Film');

        expect(screen.queryByRole('button') === null).toBe(true);
    });
});
