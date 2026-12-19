// A reader's cache filled from the layout's lists: nothing read twice, a missing list read at once, a list shown after
// 30 seconds refreshed in the background, and a new cache for another reader.

import { withDom } from '../../../helpers/dom';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession, seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { apiQuery } from '../../../../src/lib/api/browser';
import { CATEGORIES_KEY, PREFERENCES_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST, type FixtureLists } from '../../../helpers/reader';

const LISTS: FixtureLists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    setSystemTime();
});

function useCategories() {
    return useQuery({ queryKey: CATEGORIES_KEY, queryFn: () => apiQuery<typeof CATEGORY_LIST>('/api/categories') });
}

function session(lists: FixtureLists) {
    return function Session({ children }: { children: ReactNode }) {
        return <ReaderSession lists={lists}>{children}</ReaderSession>;
    };
}

describe('ReaderSession', () => {
    test('shows the lists the server read without asking again', () => {
        const { result } = renderHook(useCategories, { wrapper: session(LISTS) });

        expect(result.current.data).toEqual(CATEGORY_LIST);
        expect(api.requests).toHaveLength(0);
    });

    test('asks at once for a list the server could not read', async () => {
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        const { result } = renderHook(useCategories, { wrapper: session({ ...LISTS, categories: null }) });

        expect(result.current.isPending).toBeTrue();
        await waitFor(() => expect(result.current.data).toEqual(CATEGORY_LIST));
    });

    test('a page showing a list older than 30 seconds refreshes it, keeping the old one on screen meanwhile', async () => {
        const categories = CATEGORY_LIST.categories.map((category) => ({ ...category, name: `${category.name}!` }));
        const renamed = { ...CATEGORY_LIST, categories };

        api.answer('GET', '/api/categories', { body: renamed });

        const seen: unknown[] = [];

        function Page({ isShown }: { isShown: boolean }) {
            const sidebar = useCategories();

            seen.push(sidebar.data);

            return isShown ? <SecondView /> : null;
        }

        const { rerender } = render(<Page isShown={false} />, { wrapper: session(LISTS) });

        setSystemTime(new Date(Date.now() + 31_000));
        rerender(<Page isShown />);

        await waitFor(() => expect(seen.at(-1)).toEqual(renamed));
        expect(seen).not.toContain(undefined);
        expect(api.requests).toHaveLength(1);
    });

    test('a page showing a fresh list asks nothing', () => {
        function Page() {
            useCategories();

            return <SecondView />;
        }

        render(<Page />, { wrapper: session(LISTS) });

        expect(api.requests).toHaveLength(0);
    });

    test('another reader gets a new cache, not the last one', () => {
        const other = { ...CATEGORY_LIST, categories: [] };
        const seen: unknown[] = [];

        function Probe() {
            seen.push(useCategories().data);

            return null;
        }

        const { rerender } = render(
            <ReaderSession key="reader-a" lists={LISTS}>
                <Probe />
            </ReaderSession>,
        );

        rerender(
            <ReaderSession key="reader-b" lists={{ ...LISTS, categories: other }}>
                <Probe />
            </ReaderSession>,
        );

        expect(seen.at(-1)).toEqual(other);
    });

    test('the server and the browser seed the same state', () => {
        const server = new QueryClient();
        const browser = new QueryClient();

        seedReaderCache(server, LISTS);
        seedReaderCache(browser, LISTS);

        expect(browser.getQueryData(CATEGORIES_KEY)).toEqual(server.getQueryData(CATEGORIES_KEY));
    });

    test('seeds the preferences', () => {
        const client = new QueryClient();

        seedReaderCache(client, LISTS);

        expect(client.getQueryData(PREFERENCES_KEY)).toEqual(PREFERENCES);
    });
});

function SecondView() {
    useCategories();

    return null;
}
