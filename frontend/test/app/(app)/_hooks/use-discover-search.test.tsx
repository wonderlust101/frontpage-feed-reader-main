// useDiscoverSearch: Discover's feeds and an address's Add Feed, for the reader's search.

import { withDom } from '../../../helpers/dom';
import type { GuestFeedSummary } from '@frontpage/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactNode } from 'react';
import { useDiscoverSearch } from '../../../../src/app/(app)/_hooks/use-discover-search';
import { stubApi, type ApiStub } from '../../../helpers/api';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

function feed(id: string, title: string): GuestFeedSummary {
    return { id, title, slug: id, categoryId: 'food-cooking', siteUrl: null, iconUrl: null, description: 'Simple recipes', isFailing: false };
}

const FEEDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => feed(id, `Bake ${id}`));

function setup(open = mock()) {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    return renderHook(() => useDiscoverSearch(open, ['a']), { wrapper });
}

describe('useDiscoverSearch', () => {
    test('reads nothing until wanted, then finds at most 5 the reader doesn’t follow, each leading to its card', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: FEEDS } });

        const { result } = setup();

        expect(api.requests).toEqual([]);
        expect(result.current.find('bake').feeds).toEqual([]);
        act(() => result.current.want());
        await waitFor(() => expect(result.current.find('bake').feeds).toHaveLength(5));

        expect(result.current.find('bake').feeds.map((source) => source.name)).toEqual(['Bake b', 'Bake c', 'Bake d', 'Bake e', 'Bake f']);
        expect(result.current.find('bake').feeds[0]).toMatchObject({ href: '/discover?feed=b', detail: 'Food & Cooking · Simple recipes' });
    });

    test('when the feeds can’t be read, it finds none and isn’t loading', async () => {
        api.answer('GET', '/api/guest/feeds', { networkError: true });

        const { result } = setup();

        act(() => result.current.want());
        expect(result.current.find('bake').isLoading).toBe(true);
        await waitFor(() => expect(result.current.find('bake').isLoading).toBe(false));
        expect(result.current.find('bake').feeds).toEqual([]);
    });

    test('after a failed read, the next letter asks again, without holding the answer back', async () => {
        api.answer('GET', '/api/guest/feeds', { networkError: true }, { body: { feeds: FEEDS } });

        const { result } = setup();

        act(() => result.current.want());
        await waitFor(() => expect(result.current.find('bake').isLoading).toBe(false));
        act(() => result.current.want());
        expect(result.current.find('bake').isLoading).toBe(false);
        await waitFor(() => expect(result.current.find('bake').feeds).toHaveLength(5));
    });

    test('an address inside an address names the outer host', () => {
        const { result } = setup();

        expect(result.current.find('web.archive.org/web/2024/https://example.com').address?.label).toBe('Add Feed from web.archive.org');
    });

    test('an address gets Add Feed from its host, which opens Add Feed with it filled in', () => {
        const open = mock();
        const { result } = setup(open);
        const { address } = result.current.find('https://www.NNGroup.com/articles');

        expect(address?.label).toBe('Add Feed from nngroup.com');
        address?.run();
        expect(open).toHaveBeenCalledWith({ address: 'https://www.NNGroup.com/articles' });
        expect(result.current.find('minimalist').address).toBeUndefined();
        expect(result.current.find('https://').address).toBeUndefined();
    });
});
