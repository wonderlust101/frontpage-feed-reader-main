// useSidebarRowActions: what a sidebar row does when it's dragged or moved with Alt+↑/↓: pin at a place, unpin, file a
// feed under another category, reorder. Each is read from the requests sent and what a screen reader hears.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { UNCATEGORIZED } from '@frontpage/shared';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { shellRows, sidebarLookups } from '../../../../src/app/(app)/_lib/sidebar-rows';
import { SidebarStoreProvider } from '../../../../src/app/(app)/_lib/sidebar-store';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { useSidebarRowActions } from '../../../../src/app/(app)/_hooks/use-sidebar-row-actions';
import type { ShellCategory } from '../../../../src/components/app-shell/nav-entries';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import type { SidebarSort } from '../../../../src/features/categories/sidebar-sort';
import { readerCategoryHref } from '../../../../src/lib/routes';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, found, PREFERENCES, recordingFocus, SUBSCRIPTION_LIST, type FixtureLists } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    // A move marks the touch tip as seen; no later test file should find it so.
    localStorage.clear();
});

const DESIGN = found(CATEGORY_LIST.categories[0]);
const FILM = found(CATEGORY_LIST.categories[1]);
const CSS_TRICKS = found(SUBSCRIPTION_LIST.subscriptions[0]);

// Film pinned; with `feedPinned`, CSS-Tricks too, after it.
function withPins({ feedPinned = false } = {}): FixtureLists {
    return {
        categories: { ...CATEGORY_LIST, categories: [DESIGN, { ...FILM, pinPosition: 0 }] },
        subscriptions: { subscriptions: [{ ...CSS_TRICKS, pinPosition: feedPinned ? 1 : null }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)] },
        preferences: PREFERENCES,
    };
}

function renderActions({ lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }, sort = 'yours' }: { lists?: FixtureLists; sort?: SidebarSort } = {}) {
    const showOnRow = jest.fn();

    function Session({ children }: { children: ReactNode }) {
        return (
            <ReaderSession lists={lists}>
                <FeedbackProvider>
                    <SidebarStoreProvider init={{ sort, pathname: '/feed', openCategory: null }}>
                        <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                    </SidebarStoreProvider>
                </FeedbackProvider>
            </ReaderSession>
        );
    }

    const { focus } = recordingFocus();
    const { result } = renderHook(
        () => {
            const library = useReaderLibrary(focus).library;
            const { state } = library.categories;
            const feeds = library.subscriptions.state.subscriptions;
            const rows = shellRows({ state, feeds, pinEntries: library.pinEntries, sort, keepsUncategorized: false });
            const lookups = sidebarLookups(state.categories, feeds);
            const actions = useSidebarRowActions({ library, rows, lookups, sort, isTipDue: false, changeSort: () => {}, showOnRow, startRename: () => {} });

            return { ...actions, rows, feedback: useFeedbackStore() };
        },
        { wrapper: Session },
    );

    // A row by name, among the categories (and their feeds) or the pins.
    function row(name: string, group: 'categories' | 'pinned' = 'categories'): ShellCategory {
        const rows = result.current.rows[group].flatMap((entry) => [entry, ...(entry.feeds ?? [])]);

        return found(rows.find((entry) => entry.name === name));
    }

    return { result, row, showOnRow, said: () => result.current.feedback.getState().said.message };
}

function sent(): string[] {
    return api.requests.map(({ method, path, body }) => [method, path, ...(body === undefined ? [] : [JSON.stringify(body)])].join(' '));
}

describe('useSidebarRowActions: pins', () => {
    test('a category dropped into Pinned is pinned, then moved to its place, and the place is said', async () => {
        api.answer('POST', '/api/pins', { body: {} });
        api.answer('PUT', '/api/pins/order', { status: 204 });

        const { result, row, said } = renderActions({ lists: withPins() });

        act(() => result.current.arrange.onPin(row('Design'), 0));

        await waitFor(() => expect(said()).toBe('Pinned Design at place 1 of 2.'));
        expect(sent()).toEqual([
            'POST /api/pins {"pins":[{"type":"category","id":"design"}]}',
            'PUT /api/pins/order {"pins":[{"type":"category","id":"design"},{"type":"category","id":"film"}]}',
        ]);
    });

    test('a feed already pinned, dragged in from under its category, only moves', async () => {
        api.answer('PUT', '/api/pins/order', { status: 204 });

        const { result, row, said } = renderActions({ lists: withPins({ feedPinned: true }) });

        act(() => result.current.arrange.onPin(row('CSS-Tricks'), 0));

        await waitFor(() => expect(said()).toBe('Pinned CSS-Tricks at place 1 of 2.'));
        expect(sent()).toEqual(['PUT /api/pins/order {"pins":[{"type":"feed","id":"s-css"},{"type":"category","id":"film"}]}']);
    });

    test('when Pinned is full, nothing is moved or said, and a toast says why', async () => {
        api.answer('POST', '/api/pins', { status: 409, body: { error: { code: 'pin_limit_reached', message: '', retryable: false } } });

        const { result, row, said } = renderActions({ lists: withPins() });

        act(() => result.current.arrange.onPin(row('Design'), 0));

        await waitFor(() => expect(result.current.feedback.getState().queue.shown?.lead).toBe('Not pinned.'));
        expect(sent().map((request) => request.split(' {')[0])).toEqual(['POST /api/pins']);
        expect(said()).toBe('');
    });

    test('a pin dragged out is unpinned, and that is said', async () => {
        api.answer('POST', '/api/pins/delete', { status: 204 });

        const { result, row, said } = renderActions({ lists: withPins() });

        act(() => result.current.arrange.onUnpin(row('Film', 'pinned')));

        expect(said()).toBe('Unpinned Film.');
        await waitFor(() => expect(sent()).toEqual(['POST /api/pins/delete {"pins":[{"type":"category","id":"film"}]}']));
    });
});

describe('useSidebarRowActions: filing and moving', () => {
    test('a feed dropped on another category is filed there with no toast, and that row offers Undo once saved', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 }, { status: 204 });
        // The unread counts per category change with it.
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST }, { body: CATEGORY_LIST });

        const { result, row, showOnRow } = renderActions();

        act(() => result.current.arrange.onDropFeed(row('CSS-Tricks'), row('Film')));

        await waitFor(() => expect(showOnRow).toHaveBeenCalledTimes(1));
        expect(sent().slice(0, 2)).toEqual(['PUT /api/subscriptions/category {"ids":["s-css"],"categoryId":"film"}', 'GET /api/categories']);

        const [href, word, message, filed, undo] = showOnRow.mock.calls[0] ?? [];

        expect([href, word, message, filed]).toEqual([readerCategoryHref('film'), 'Filed', 'Filed CSS-Tricks under Film. Undo, or Ctrl+Z.', { id: 's-css', categoryId: 'film' }]);
        expect(result.current.feedback.getState().queue.shown).toBeNull();
        act(() => undo?.());
        await waitFor(() => expect(sent()).toContain('PUT /api/subscriptions/category {"ids":["s-css"],"categoryId":"design"}'));
    });

    test('a feed dropped on its own category stays, and nothing is sent', () => {
        const { result, row, showOnRow } = renderActions();

        act(() => result.current.arrange.onDropFeed(row('CSS-Tricks'), row('Design')));

        expect(showOnRow).not.toHaveBeenCalled();
        expect(sent()).toEqual([]);
    });

    test('Alt+↑ on a category sends the new order and says the place; on the first, says why nothing moved', async () => {
        api.answer('PUT', '/api/categories/order', { status: 204 });

        const { result, row, said } = renderActions();

        act(() => result.current.arrange.onMove(row('Design'), 'categories', 'up'));
        expect(said()).toBe('Design is already first.');
        expect(sent()).toEqual([]);

        act(() => result.current.arrange.onMove(row('Film'), 'categories', 'up'));
        expect(said()).toBe('Film moved to place 1 of 2.');
        await waitFor(() => expect(sent()).toEqual(['PUT /api/categories/order {"ids":["film","design"]}']));
    });

    test('Alt+↓ on a pin sends the whole pinned order and says the place; on the last, says why nothing moved', async () => {
        api.answer('PUT', '/api/pins/order', { status: 204 });

        const { result, row, said } = renderActions({ lists: withPins({ feedPinned: true }) });

        act(() => result.current.arrange.onMove(row('CSS-Tricks', 'pinned'), 'pinned', 'down'));
        expect(said()).toBe('CSS-Tricks is already last.');
        expect(sent()).toEqual([]);

        act(() => result.current.arrange.onMove(row('Film', 'pinned'), 'pinned', 'down'));
        expect(said()).toBe('Film moved to place 2 of 2.');
        await waitFor(() => expect(sent()).toEqual(['PUT /api/pins/order {"pins":[{"type":"feed","id":"s-css"},{"type":"category","id":"film"}]}']));
    });

    test('under A–Z the categories aren’t the reader’s to arrange; Pinned still is', () => {
        const { result } = renderActions({ sort: 'name' });

        expect(result.current.arrange.categories).toBe(false);
        expect(result.current.arrange.pinned).toBe(true);
    });
});

describe('useSidebarRowActions: menus', () => {
    test('a category and a feed have a menu; Uncategorized, which the reader didn’t make, has none', () => {
        const { result, row } = renderActions();
        const uncategorized = found(result.current.rows.categories.find((entry) => entry.href === readerCategoryHref(UNCATEGORIZED)));

        expect(result.current.rowMenu(row('Design'), 'categories')).not.toBeNull();
        expect(result.current.rowMenu(row('CSS-Tricks'), 'categories')).not.toBeNull();
        expect(result.current.rowMenu(uncategorized, 'categories')).toBeNull();
    });
});
