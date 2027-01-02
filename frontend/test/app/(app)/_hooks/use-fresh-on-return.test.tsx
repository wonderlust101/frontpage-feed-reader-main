// useFreshOnReturn: a list shown again starts over from a fresh first page when its data is over 5 minutes old or a
// write marked it out of date, and never changes while it stays shown.

import { withDom } from '../../../helpers/dom';
import type { InfiniteData } from '@tanstack/react-query';
import { QueryClientProvider, useInfiniteQuery, type QueryClient } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import { Activity } from 'react';
import { useFreshOnReturn } from '../../../../src/app/(app)/_hooks/use-fresh-on-return';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import { itemsKey, itemsQuery, type ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub } from '../../../helpers/api';

withDom();

const SCOPE: ItemScope = { kind: 'all' };
const MINUTE = 60_000;

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
});

afterEach(() => {
    api.restore();
    client.clear();
});

function page(id: string, nextCursor: string | null): ItemListResponse {
    return { items: [{ id, title: id } as ItemSummary], nextCursor, asOf: new Date().toISOString(), hasPictures: null };
}

// Two pages loaded, read `minutesAgo` minutes ago.
function seed(minutesAgo: number) {
    client.setQueryData<InfiniteData<ItemListResponse, string | null>>(itemsKey(SCOPE), { pages: [page('a', 'c1'), page('b', null)], pageParams: [null, 'c1'] }, { updatedAt: Date.now() - minutesAgo * MINUTE });
}

function pages() {
    return client.getQueryData<InfiniteData<ItemListResponse>>(itemsKey(SCOPE))?.pages.length;
}

// The list as ArticleList holds it: the query, and the hook.
function List() {
    useInfiniteQuery(itemsQuery(SCOPE, null));
    useFreshOnReturn(SCOPE);

    return null;
}

function Shown({ shown }: { shown: boolean }) {
    return (
        <QueryClientProvider client={client}>
            <LibrarySourceContext value={READER_SOURCE}>
                <Activity mode={shown ? 'visible' : 'hidden'}>
                    <List />
                </Activity>
            </LibrarySourceContext>
        </QueryClientProvider>
    );
}

async function settle() {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
}

describe('useFreshOnReturn', () => {
    test('data 6 minutes old, shown again: keeps only the first page and reads it again', async () => {
        seed(6);
        api.answer('GET', '/api/items', { body: page('fresh', 'c2') });
        render(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(1);
        expect(pages()).toBe(1);
        expect(client.getQueryData<InfiniteData<ItemListResponse>>(itemsKey(SCOPE))?.pages[0]?.items[0]?.id).toBe('fresh');
    });

    test('data 2 minutes old: no request, both pages kept', async () => {
        seed(2);
        render(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(0);
        expect(pages()).toBe(2);
    });

    test('no request while it stays shown, even once old or out of date; shown again, it reads', async () => {
        seed(0);

        const { rerender } = render(<Shown shown />);

        await settle();
        seed(6);
        await act(() => client.invalidateQueries({ queryKey: itemsKey(SCOPE), refetchType: 'none' }));
        rerender(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(0);

        api.answer('GET', '/api/items', { body: page('fresh', null) });
        rerender(<Shown shown={false} />);
        rerender(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(1);
        expect(pages()).toBe(1);
    });

    test('a list a write marked out of date while hidden reads again when shown, however new', async () => {
        seed(0);

        const { rerender } = render(<Shown shown />);

        await settle();
        rerender(<Shown shown={false} />);
        await act(() => client.invalidateQueries({ queryKey: itemsKey(SCOPE), refetchType: 'none' }));
        api.answer('GET', '/api/items', { body: page('fresh', null) });
        rerender(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(1);
        expect(pages()).toBe(1);
    });

    test.each([
        ['an old one', 6, false],
        ['one marked out of date', 0, true],
    ])('%s, left before its answer: it is read again the next time too', async (_, minutesAgo, isOutOfDate) => {
        seed(minutesAgo);

        if (isOutOfDate)
            await client.invalidateQueries({ queryKey: itemsKey(SCOPE), refetchType: 'none' });

        api.answer('GET', '/api/items', { held: true, body: page('late', null) }, { body: page('fresh', null) });

        const { rerender } = render(<Shown shown />);

        await settle();
        rerender(<Shown shown={false} />);
        await act(() => client.cancelQueries({ queryKey: itemsKey(SCOPE) }));
        rerender(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(2);
        expect(client.getQueryData<InfiniteData<ItemListResponse>>(itemsKey(SCOPE))?.pages[0]?.items[0]?.id).toBe('fresh');
        api.release();
    });

    // Writing to a list makes it count as just read, and leaving it takes back only the read.
    test('so is one where a row was marked before the reader left', async () => {
        seed(6);
        api.answer('GET', '/api/items', { held: true, body: page('late', null) }, { body: page('fresh', null) });

        const { rerender } = render(<Shown shown />);

        await settle();
        act(() => void client.setQueryData<InfiniteData<ItemListResponse>>(itemsKey(SCOPE), (data) => data && { ...data, pages: [...data.pages] }));
        rerender(<Shown shown={false} />);
        rerender(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(2);
        api.release();
    });

    test('a remount reads an old list again', async () => {
        seed(0);

        const { unmount } = render(<Shown shown />);

        await settle();
        unmount();
        seed(6);
        api.answer('GET', '/api/items', { body: page('fresh', null) });
        render(<Shown shown />);
        await settle();

        expect(api.requests).toHaveLength(1);
    });
});
