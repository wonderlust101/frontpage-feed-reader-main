// useCanonicalAddress: when the open page's category or feed gets a new slug (a rename, anywhere), the address follows
// it, so a refresh still lands on the page; a slug the cache had from the start is never followed (it may be stale).

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useCanonicalAddress } from '../../../../src/app/(app)/_hooks/use-canonical-address';
import type { ScopeIds } from '../../../../src/features/items/items-query';
import { CATEGORIES_KEY, SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { navigations, path, replacements, trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, PREFERENCES, ReaderSourceSession, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

beforeEach(() => trackNavigations());

function setup(pathname: string, scope: ScopeIds, shortId: string | null = null) {
    path.name = pathname;

    const wrapper = ({ children }: { children: ReactNode }) => (
        <ReaderSourceSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>{children}</ReaderSourceSession>
    );

    return renderHook(
        () => {
            useCanonicalAddress(scope, shortId);

            return useQueryClient();
        },
        { wrapper },
    );
}

function renameCategory(client: ReturnType<typeof useQueryClient>, slug: string) {
    act(() => {
        client.setQueryData(CATEGORIES_KEY, { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((c) => (c.id === 'design' ? { ...c, name: 'Craft', slug } : c)) });
    });
}

describe('useCanonicalAddress', () => {
    test('a category renamed while its page is open: the address takes the new slug, once', async () => {
        const { result, rerender } = setup('/category/design', { kind: 'category', id: 'design' });

        renameCategory(result.current, 'craft');
        await waitFor(() => expect(navigations.length).toBe(1));
        rerender();

        expect(navigations).toEqual(['/category/craft']);
        // In place of the old address, which leads nowhere now.
        expect(replacements).toEqual(['/category/craft']);
    });

    test("an article's address follows its list's new slug, and keeps the article", async () => {
        const { result } = setup('/category/design/x7Kp2mQa', { kind: 'category', id: 'design' }, 'x7Kp2mQa');

        renameCategory(result.current, 'craft');
        await waitFor(() => expect(navigations.length).toBe(1));

        expect(navigations).toEqual(['/category/craft/x7Kp2mQa']);
    });

    test('a feed retitled while its page is open', async () => {
        const { result } = setup('/feed/f-css', { kind: 'feed', id: 'f-css' });

        act(() => {
            result.current.setQueryData(SUBSCRIPTIONS_KEY, { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((s) => (s.feedId === 'f-css' ? { ...s, title: 'Tricks', slug: 'tricks' } : s)) });
        });
        await waitFor(() => expect(navigations.length).toBe(1));

        expect(navigations).toEqual(['/feed/tricks']);
    });

    test('nothing moves while the slug stays (a recolour, a name with the same slug)', async () => {
        const { result } = setup('/category/design', { kind: 'category', id: 'design' });

        renameCategory(result.current, 'design');
        // Lets the cache's change reach the hook, as the tests above wait for it.
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

        expect(navigations).toEqual([]);
    });

    test('a slug that differs from the address from the start is not followed: the cache may trail a rename made elsewhere', () => {
        setup('/category/craft', { kind: 'category', id: 'design' });

        expect(navigations).toEqual([]);
    });

    test('All Items has no slug to follow', () => {
        setup('/all', { kind: 'all' });

        expect(navigations).toEqual([]);
    });
});
