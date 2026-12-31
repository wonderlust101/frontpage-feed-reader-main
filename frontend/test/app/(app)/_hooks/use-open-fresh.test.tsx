// useOpenFresh: a list opened from a link is read again, now if it is on screen and as it shows if not; Back's isn't.

import { withDom } from '../../../helpers/dom';
import { QueryClientProvider, useInfiniteQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { useEffect } from 'react';
import type { ItemListResponse } from '@frontpage/shared';
import { useOpenFresh } from '../../../../src/app/(app)/_hooks/use-open-fresh';
import { ReaderNavStoreProvider, useReaderNavStore } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { itemsKey, itemsQuery, type ScopeIds } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const ALL: ScopeIds = { kind: 'all' };
const DESIGN: ScopeIds = { kind: 'category', id: 'design' };
const CSS: ScopeIds = { kind: 'feed', id: 'f-css' };
const LOOKUPS = { categories: CATEGORY_LIST.categories, feeds: SUBSCRIPTION_LIST.subscriptions };
const LINKS = [
    ['Front Page', '/all'],
    ['Design', '/category/design'],
    ['CSS-Tricks', '/feed/f-css'],
    ['An article', '/feed/f-css/x7Kp2mQa'],
    ['Gone', '/category/gone'],
    ['Elsewhere', 'https://example.test/feed/f-css'],
    ['Skip to Content', '#main'],
] as const;
const PAGE: ItemListResponse = { items: [], nextCursor: null, asOf: '2026-12-27T14:00:00.000Z', hasPictures: null };

let api: ApiStub;
let client: QueryClient;
let scrollTo: Mock<typeof window.scrollTo>;
let jump: (href: string) => void;
let nav: ReturnType<typeof useReaderNavStore>;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    scrollTo = spyOn(window, 'scrollTo').mockImplementation(() => {});
    window.history.replaceState(null, '', '/category/design');

    for (const scope of [ALL, DESIGN, CSS])
        client.setQueryData<InfiniteData<ItemListResponse, string | null>>(itemsKey(scope), { pages: [PAGE], pageParams: [null] });
});

afterEach(() => {
    scrollTo.mockRestore();
    window.history.replaceState(null, '', '/');
    api.restore();
    client.clear();
});

// The shell round its links, with Design's list on screen.
function Shell() {
    const { openFresh, onLinkClick } = useOpenFresh(LOOKUPS);
    const readerNav = useReaderNavStore();

    useInfiniteQuery(itemsQuery(DESIGN, null));
    useEffect(() => {
        jump = openFresh;
        nav = readerNav;
    });

    return (
        <div onClick={(event) => {
            onLinkClick(event);
            // The page stays: happy-dom would follow the link.
            event.preventDefault();
        }}
        >
            {/* One is pressed on what is inside it. Only the open list's: happy-dom follows such a link before the click bubbles. */}
            {LINKS.map(([name, href]) => <a key={name} href={href}>{name === 'Design' ? <span>{name}</span> : name}</a>)}
            <a href={LINKS[2][1]} onClick={() => readerNav.getState().setReturnTo('x7Kp2mQa')}>Back</a>
            <button type="button">Not a link</button>
        </div>
    );
}

function renderShell() {
    render(<QueryClientProvider client={client}><ReaderNavStoreProvider><Shell /></ReaderNavStoreProvider></QueryClientProvider>);
}

async function press(name: string, options = {}) {
    await act(async () => {
        fireEvent.click(screen.getByText(name), options);
        await new Promise((resolve) => setTimeout(resolve, 10));
    });
}

function marked(): ScopeIds[] {
    return [ALL, DESIGN, CSS].filter((scope) => client.getQueryState(itemsKey(scope))?.isInvalidated);
}

describe('useOpenFresh', () => {
    test('a link to another list marks that list and no other', async () => {
        renderShell();
        await press('CSS-Tricks');

        expect(marked()).toEqual([CSS]);
        expect(api.requests).toHaveLength(0);
        expect(scrollTo).not.toHaveBeenCalled();
    });

    test("the open list's own link reads it again and goes to the top", async () => {
        api.answer('GET', '/api/items', { body: { ...PAGE, asOf: '2026-12-27T14:20:00.000Z' } });
        renderShell();
        await press('Design');

        expect(api.queries).toEqual(['category=design']);
        expect(client.getQueryData<InfiniteData<ItemListResponse>>(itemsKey(DESIGN))?.pages[0]?.asOf).toBe('2026-12-27T14:20:00.000Z');
        expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    });

    test.each(['An article', 'Gone', 'Elsewhere', 'Skip to Content', 'Not a link'])('%s marks nothing', async (name) => {
        renderShell();
        await press(name);

        expect(marked()).toEqual([]);
        expect(api.requests).toHaveLength(0);
        expect(scrollTo).not.toHaveBeenCalled();
    });

    // The link puts a page more between the article and its list than when a row opened it: a step back in the history is
    // Settings now.
    test('a link from Settings to the article forgets that a row opened it; one to another page of Settings doesn\'t', async () => {
        window.history.replaceState(null, '', '/settings/reading');
        renderShell();
        act(() => nav.getState().setOpenedFrom({ href: '/feed/f-css', shortId: 'x7Kp2mQa' }));
        await press('Elsewhere');
        await press('Front Page', { ctrlKey: true });
        expect(nav.getState().openedFrom).not.toBeNull();

        await press('An article');
        expect(nav.getState().openedFrom).toBeNull();
    });

    test('a row\'s own link to its article keeps where it was opened from', async () => {
        renderShell();
        act(() => nav.getState().setOpenedFrom({ href: '/category/design', shortId: 'x7Kp2mQa' }));
        await press('An article');

        expect(nav.getState().openedFrom).toEqual({ href: '/category/design', shortId: 'x7Kp2mQa' });
    });

    test('Back marks nothing: its list keeps the place it was left at', async () => {
        window.history.replaceState(null, '', '/feed/f-css/x7Kp2mQa');
        renderShell();
        await press('Back');

        expect(marked()).toEqual([]);
    });

    // The article page asks for its row back however it is left, and only a list with that row takes the request away.
    test('an article left by the sidebar holds no later link back', async () => {
        renderShell();
        act(() => nav.getState().setReturnTo('x7Kp2mQa'));
        await press('CSS-Tricks');

        expect(marked()).toEqual([CSS]);
    });

    test('a Ctrl-click, which opens a new tab, marks nothing', async () => {
        renderShell();
        await press('CSS-Tricks', { ctrlKey: true });

        expect(marked()).toEqual([]);
    });

    test('search marks the list it jumps to', async () => {
        renderShell();
        await act(async () => jump('/all'));

        expect(marked()).toEqual([ALL]);
    });

    test('while a write is saving, the open list is only marked', async () => {
        const write = client.getMutationCache().build(client, { mutationFn: () => new Promise(() => {}) });

        void write.execute(undefined);
        renderShell();
        await press('Design');

        expect(marked()).toEqual([DESIGN]);
        expect(api.requests).toHaveLength(0);
    });
});
