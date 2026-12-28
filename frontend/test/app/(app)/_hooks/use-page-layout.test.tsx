// usePageLayout: a page's layout from the reader's cached lists, right at the first render and live after a change.

import { withDom } from '../../../helpers/dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { usePageLayout } from '../../../../src/app/(app)/_hooks/use-page-layout';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, SUBSCRIPTION_LIST, type FixtureLists, ReaderSourceSession } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

const CARDS = { preferences: { layout: 'cards', uncategorizedLayout: null, isLayoutPicked: true, seen: [] as never[] } } as const;

function setup(scope: ItemScope, lists: Partial<FixtureLists> = {}) {
    const all: FixtureLists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: CARDS, ...lists };
    const wrapper = ({ children }: { children: ReactNode }) => <ReaderSourceSession lists={all}>{children}</ReaderSourceSession>;

    return renderHook(() => ({ client: useQueryClient(), page: usePageLayout(scope) }), { wrapper });
}

describe('usePageLayout', () => {
    test('returns the resolved layout at the first render, without a request', () => {
        const { result } = setup({ kind: 'feed', id: 'f-css', slug: 'f-css' });

        expect(result.current.page).toEqual({ layout: 'cards', own: null, parent: { name: 'Design', layout: 'cards' }, pageName: 'CSS-Tricks' });
        expect(api.requests).toHaveLength(0);
    });

    test('names All Items and a category', () => {
        expect(setup({ kind: 'all' }).result.current.page.pageName).toBe('Front Page');
        expect(setup({ kind: 'category', id: 'design', slug: 'design' }).result.current.page.pageName).toBe('Design');
        expect(setup({ kind: 'category', id: 'uncategorized', slug: 'uncategorized' }).result.current.page.pageName).toBe('Uncategorized');
    });

    test('shows List while a list is missing', () => {
        api.answer('GET', '/api/preferences', { held: true });
        api.answer('GET', '/api/categories', { held: true });
        api.answer('GET', '/api/subscriptions', { held: true });

        const { result } = setup({ kind: 'feed', id: 'f-css', slug: 'f-css' }, { preferences: null, categories: null, subscriptions: null });

        expect(result.current.page.layout).toBe('list');
    });

    test.each([
        ['subscriptions', { kind: 'feed', id: 'f-css', slug: 'f-css' } as const, { subscriptions: null }],
        ['categories', { kind: 'category', id: 'design', slug: 'design' } as const, { categories: null }],
        ['preferences', { kind: 'all' } as const, { preferences: null }],
    ])('shows List while only the %s are missing', (_name, scope, missing) => {
        api.answer('GET', /\/api\/(preferences|categories|subscriptions)/, { held: true });

        const { result } = setup(scope, missing);

        expect(result.current.page.layout).toBe('list');
    });

    test('a feed moved in the subscriptions cache redraws with no request', async () => {
        const { result } = setup({ kind: 'feed', id: 'f-css', slug: 'f-css' });
        const moved = SUBSCRIPTION_LIST.subscriptions.map((s) => (s.feedId === 'f-css' ? { ...s, categoryId: 'film' } : s));

        act(() => {
            result.current.client.setQueryData(SUBSCRIPTIONS_KEY, { subscriptions: moved });
        });

        await waitFor(() => expect(result.current.page.parent?.name).toBe('Film'));
        expect(api.requests).toHaveLength(0);
    });
});
