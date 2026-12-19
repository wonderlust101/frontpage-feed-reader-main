// A category's address: a guest sees a catalogue category (titled with its name) or not found; an ended session goes
// through /signed-out and back.

import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { withDom } from '../../../../helpers/dom';
import '../../../../helpers/link';
import '../../../../helpers/navigation';
import { renderPageBody } from '../../../../helpers/page-body';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: CategoryPage, generateMetadata } = await import('../../../../../src/app/(app)/c/[categoryId]/page');
const { GUEST_CATEGORIES } = await import('../../../../../src/features/categories/guest-categories');

withDom();

afterEach(() => {
    request.cookie = '';
});

function open(categoryId: string) {
    return renderPageBody(CategoryPage({ params: Promise.resolve({ categoryId }) } as never) as never);
}

describe('category page, for a guest', () => {
    const [category] = GUEST_CATEGORIES;

    test('shows a catalogue category, titled with its name', async () => {
        const view = render(<>{await open(category!.id)}</>);

        expect(view.getByRole('heading', { level: 1 }).textContent).toBe(category!.name);
        expect((await generateMetadata({ params: Promise.resolve({ categoryId: category!.id }) } as never)).title).toBe(category!.name);
    });

    test('is not found for any other slug', async () => {
        await expect(open('not-a-catalogue-category')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });
});

describe('category page, for a reader', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
        request.cookie = 'better-auth.session_token=abc';
    });

    afterEach(() => api.restore());

    test('with an ended session, redirects through /signed-out and back', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });
        api.answer('GET', /.*/, ...Array.from({ length: 6 }, () => ({ status: 401 })));

        const error = await open('design').catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Fc%2Fdesign');
    });
});
