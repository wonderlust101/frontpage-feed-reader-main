// A category's address: a guest sees a catalogue category (titled with its name, its first page from the public read)
// or not found; an ended session goes through /signed-out and back.

import type { ReactElement } from 'react';
import type { ListPageProps } from '../../../../../src/app/(app)/_components/list-frame';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { SectionSwitch } from '../../../../../src/components/app-shell/section-switch';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import '../../../../helpers/navigation';
import { renderPageBody } from '../../../../helpers/page-body';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: CategoryPage, generateMetadata } = await import('../../../../../src/app/(app)/category/[slug]/page');
const { GUEST_CATEGORIES } = await import('../../../../../src/features/categories/guest-categories');
const { GuestListPage } = await import('../../../../../src/app/(app)/_components/guest-list-page');

const PAGE = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

afterEach(() => {
    request.cookie = '';
});

async function open(slug: string) {
    return (await renderPageBody(CategoryPage({ params: Promise.resolve({ slug }) } as never) as never)) as ReactElement<ListPageProps>;
}

test('has the section tabs first, outside what waits for the visitor', () => {
    expect(CategoryPage({ params: Promise.resolve({ slug: 'design' }) } as never).props.children[0].type).toBe(SectionSwitch);
});

describe('category page, for a guest', () => {
    const [category] = GUEST_CATEGORIES;
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
    });

    afterEach(() => api.restore());

    test('shows a catalogue category in its device colour, titled with its name, with the public first page', async () => {
        api.answer('GET', '/api/guest/items', { body: PAGE });

        const page = await open(category!.id);

        expect(page.type).toBe(GuestListPage);
        expect(page.props.scope).toEqual({ kind: 'category', id: category!.id, slug: category!.id });
        expect(page.props.title).toBe(category!.name);
        expect(page.props.color).toStartWith(`var(--category-${category!.id}, `);
        expect(await page.props.firstPage).toEqual(PAGE);
        expect((await generateMetadata({ params: Promise.resolve({ slug: category!.id }) } as never)).title).toBe(category!.name);
    });

    test('with Unread only, has no first page and asks for none', async () => {
        request.cookie = 'frontpage-unread-only=1';

        const page = await open(category!.id);

        expect(page.props.unreadOnly).toBeTrue();
        expect(await page.props.firstPage).toBeNull();
        expect(api.requests).toEqual([]);
    });

    test('is not found for any other slug, the old ones included', async () => {
        await expect(open('not-a-catalogue-category')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        await expect(open('frontend')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect(api.requests).toEqual([]);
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

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Fcategory%2Fdesign');
    });
});
