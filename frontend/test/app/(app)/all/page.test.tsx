// The /all address: a guest gets the catalogue's first page (none with Unread only, so the browser fills the skeleton);
// an ended session goes through /signed-out and back.

import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ListPageProps } from '../../../../src/app/(app)/_components/list-frame';
import { stubApi, type ApiStub } from '../../../helpers/api';
import '../../../helpers/navigation';
import { renderPageBody } from '../../../helpers/page-body';
import { request } from '../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: AllItemsPage } = await import('../../../../src/app/(app)/all/page');
const { GuestListPage } = await import('../../../../src/app/(app)/_components/guest-list-page');

type ListPage = ReactElement<ListPageProps>;

const PAGE = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

afterEach(() => {
    request.cookie = '';
});

describe('All items page, for a guest', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
    });

    afterEach(() => api.restore());

    test('draws All items with the public first page, read without a cookie', async () => {
        api.answer('GET', '/api/guest/items', { body: PAGE });

        const page = (await renderPageBody(AllItemsPage())) as ListPage;

        expect(page.type).toBe(GuestListPage);
        expect(page.props.scope).toEqual({ kind: 'all' });
        expect(page.props.title).toBe('All items');
        expect(page.props.unreadOnly).toBeFalse();
        expect(await page.props.firstPage).toEqual(PAGE);
        expect(api.requests).toEqual([{ method: 'GET', path: '/api/guest/items', body: undefined, cookie: null }]);
    });

    test('with Unread only, has no first page and asks for none', async () => {
        request.cookie = 'frontpage-unread-only=1';

        const page = (await renderPageBody(AllItemsPage())) as ListPage;

        expect(page.props.unreadOnly).toBeTrue();
        expect(await page.props.firstPage).toBeNull();
        expect(api.requests).toEqual([]);
    });
});

describe('feed page, for a reader', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
        request.cookie = 'better-auth.session_token=abc';
    });

    afterEach(() => api.restore());

    test('with an ended session, redirects through /signed-out and back', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });
        api.answer('GET', /.*/, ...Array.from({ length: 6 }, () => ({ status: 401 })));

        const error = await renderPageBody(AllItemsPage()).catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Fall');
    });
});
