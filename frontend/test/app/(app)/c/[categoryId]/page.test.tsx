// A guest on a category's address: a catalogue category shows (titled with its name), any other slug is not found.

import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement, ReactNode } from 'react';
import '../../../../helpers/navigation';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const { default: CategoryPage, generateMetadata } = await import('../../../../../src/app/(app)/c/[categoryId]/page');
const { GUEST_CATEGORIES } = await import('../../../../../src/features/categories/guest-categories');

afterEach(() => {
    request.cookie = '';
});

// The page is a frame around <Suspense> around the part that reads the request; that part is rendered here.
function renderInside(categoryId: string) {
    const frame = CategoryPage({ params: Promise.resolve({ categoryId }) } as never) as ReactElement<{ children: ReactElement<{ children: ReactElement }> }>;
    const inner = frame.props.children.props.children as ReactElement<object, (props: object) => Promise<ReactNode>>;

    return inner.type(inner.props);
}

describe('category page, for a guest', () => {
    const [category] = GUEST_CATEGORIES;

    test('shows a catalogue category, titled with its name', async () => {
        expect(await renderInside(category!.id)).toBeTruthy();
        expect((await generateMetadata({ params: Promise.resolve({ categoryId: category!.id }) } as never)).title).toBe(category!.name);
    });

    test('is not found for any other slug', async () => {
        await expect(renderInside('not-a-catalogue-category')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });
});
