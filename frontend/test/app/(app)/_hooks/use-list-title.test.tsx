// useListTitle: a list page's title and colour follow a rename in the reader's caches, and retitle the tab.

import { withDom } from '../../../helpers/dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useListTitle } from '../../../../src/app/(app)/_hooks/use-list-title';
import { NO_FIELD } from '../../../../src/features/categories/fields';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { CATEGORIES_KEY, SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { CATEGORY_LIST, SUBSCRIPTION_LIST, PREFERENCES, ReaderSourceSession } from '../../../helpers/reader';

withDom();

function setup(scope: ItemScope, initial: { title: string; color: string }) {
    const wrapper = ({ children }: { children: ReactNode }) => (
        <ReaderSourceSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>{children}</ReaderSourceSession>
    );

    return renderHook(() => ({ client: useQueryClient(), live: useListTitle(scope, initial) }), { wrapper });
}

describe('useListTitle', () => {
    test('a renamed category changes the title and the tab', async () => {
        const { result } = setup({ kind: 'category', id: 'design', slug: 'design' }, { title: 'Design', color: 'x' });

        act(() => {
            result.current.client.setQueryData(CATEGORIES_KEY, { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((c) => (c.id === 'design' ? { ...c, name: 'Craft' } : c)) });
        });

        await waitFor(() => expect(result.current.live.title).toBe('Craft'));
        expect(document.title).toBe('Craft · Frontpage');
    });

    test('a renamed feed changes the title and the tab', async () => {
        const { result } = setup({ kind: 'feed', id: 'f-css', slug: 'f-css' }, { title: 'CSS-Tricks', color: 'x' });

        act(() => {
            result.current.client.setQueryData(SUBSCRIPTIONS_KEY, { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((s) => (s.feedId === 'f-css' ? { ...s, title: 'Tricks' } : s)) });
        });

        await waitFor(() => expect(result.current.live.title).toBe('Tricks'));
        expect(document.title).toBe('Tricks · Frontpage');
    });

    test('renamed back to the name the page opened with, the tab follows', async () => {
        const { result } = setup({ kind: 'category', id: 'design', slug: 'design' }, { title: 'Design', color: 'x' });
        const rename = (name: string) => act(() => {
            result.current.client.setQueryData(CATEGORIES_KEY, { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.map((c) => (c.id === 'design' ? { ...c, name } : c)) });
        });

        rename('Craft');
        await waitFor(() => expect(document.title).toBe('Craft · Frontpage'));
        rename('Design');
        await waitFor(() => expect(result.current.live.title).toBe('Design'));
        expect(document.title).toBe('Design · Frontpage');
    });

    test('a feed moved to Uncategorized takes the no-colour field', async () => {
        const { result } = setup({ kind: 'feed', id: 'f-css', slug: 'f-css' }, { title: 'CSS-Tricks', color: 'var(--color-field-sky)' });

        act(() => {
            result.current.client.setQueryData(SUBSCRIPTIONS_KEY, { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((s) => (s.feedId === 'f-css' ? { ...s, categoryId: null } : s)) });
        });

        await waitFor(() => expect(result.current.live.color).toBe(NO_FIELD.color));
    });

    test('All Items keeps its own title', () => {
        const { result } = setup({ kind: 'all' }, { title: 'Front Page', color: 'y' });

        expect(result.current.live).toEqual({ title: 'Front Page', color: 'y' });
    });
});
