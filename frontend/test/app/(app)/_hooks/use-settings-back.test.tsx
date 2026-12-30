// Settings' way back: the reader page open before it, which the shell remembers while Settings' pages change.

import { withDom } from '../../../helpers/dom';
import type { ItemResponse } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { useSettingsBack } from '../../../../src/app/(app)/_hooks/use-settings-back';
import { itemQuery, type ItemScope } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { ReaderQueries } from '../../../helpers/reader';

withDom();

const DESIGN: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
const CATEGORY = { id: 'design', slug: 'design', name: 'Design', color: null };

interface Page { path: string; scope: ItemScope | null; category?: typeof CATEGORY }

let client: QueryClient;

beforeEach(() => {
    client = createQueryClient();
});

function renderBack(path: string, scope: ItemScope | null) {
    const wrapper = ({ children }: { children: ReactNode }) => <ReaderQueries client={client}>{children}</ReaderQueries>;

    return renderHook(({ path, scope, category = CATEGORY }: Page) => useSettingsBack(path, scope, { categories: [category], feeds: [] }), {
        wrapper,
        initialProps: { path, scope } as Page,
    });
}

describe('useSettingsBack', () => {
    test('goes to the page open before Settings, through every page of Settings', () => {
        const { result, rerender } = renderBack('/all', { kind: 'all' });

        rerender({ path: '/category/design', scope: DESIGN });
        rerender({ path: '/settings', scope: null });
        rerender({ path: '/settings/account', scope: null });

        expect(result.current).toMatchObject({ href: '/category/design', label: 'Design' });
    });

    test('goes to the front page when Settings is the first page', () => {
        expect(renderBack('/settings', null).result.current.href).toBe('/all');
    });

    test('still finds a category renamed in Settings, at its new address', () => {
        const { result, rerender } = renderBack('/category/design', DESIGN);

        rerender({ path: '/settings/subscriptions', scope: null, category: { ...CATEGORY, slug: 'type', name: 'Type' } });

        expect(result.current).toMatchObject({ href: '/category/type', label: 'Type' });
    });

    test('names the article it goes back to', () => {
        client.setQueryData(itemQuery(DESIGN, 'a1').queryKey, { item: { title: 'Grid by hand' }, newer: null, older: null } as ItemResponse);

        const { result, rerender } = renderBack('/category/design/a1', DESIGN);

        rerender({ path: '/settings', scope: null });

        expect(result.current).toMatchObject({ href: '/category/design/a1', label: 'Grid by hand' });
    });
});
