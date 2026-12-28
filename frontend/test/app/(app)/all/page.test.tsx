// The /all address: a guest gets the catalogue's first page (none with Unread only, so the browser fills the skeleton);
// an ended session goes through /signed-out and back, and a new reader to the welcome.

import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ListPageProps } from '../../../../src/app/(app)/_components/list-frame';
import { SectionSwitch } from '../../../../src/components/app-shell/section-switch';
import { stubApi, type ApiStub } from '../../../helpers/api';
import '../../../helpers/navigation';
import { renderPageBody as renderBody } from '../../../helpers/page-body';
import { PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';
import { request } from '../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: AllItemsPage } = await import('../../../../src/app/(app)/all/page');
const { ReaderListPage } = await import('../../../../src/app/(app)/_components/reader-list-page');
const { VerifyEmailNotice } = await import('../../../../src/features/auth/components/verify-email-notice');
const { GuestListPage } = await import('../../../../src/app/(app)/_components/guest-list-page');

type ListPage = ReactElement<ListPageProps>;

// Inside the <ViewTransition> that the small front page grows into.
const frameOf = (page: ReactElement) => (page as ReactElement<{ children: ReactElement<{ children: ReactElement[] }> }>).props.children;
const renderPageBody = (page: ReactElement) => renderBody(frameOf(page));

const PAGE = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

afterEach(() => {
    request.cookie = '';
});

test('has the section tabs first, outside what waits for the visitor', () => {
    expect(frameOf(AllItemsPage()).props.children[0]?.type).toBe(SectionSwitch);
});

describe('All Items page, for a guest', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
    });

    afterEach(() => api.restore());

    test('draws All Items with the public first page, read without a cookie', async () => {
        api.answer('GET', '/api/guest/items', { body: PAGE });

        const page = (await renderPageBody(AllItemsPage())) as ListPage;

        expect(page.type).toBe(GuestListPage);
        expect(page.props.scope).toEqual({ kind: 'all' });
        expect(page.props.title).toBe('Front Page');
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

    // What the page draws above the list for this reader and this cookie.
    async function drawn(emailVerified: boolean, dismissedBy?: string) {
        request.cookie = `better-auth.session_token=abc${dismissedBy ? `; frontpage-verify-dismissed=${dismissedBy}` : ''}`;
        api.answer('GET', '/api/auth/get-session', { body: { session: {}, user: { id: 'reader-a', name: 'Ada', email: 'ada@example.com', emailVerified } } });
        api.answer('GET', '/api/items', { body: PAGE });
        api.answer('GET', '/api/preferences', { body: PREFERENCES });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const page = (await renderPageBody(AllItemsPage())) as ReactElement<{ children: (ReactElement<{ userId?: string }> | false)[] }>;

        return page.props.children.filter((child) => child !== false);
    }

    test('an unverified reader gets the reminder above the list, for their own id', async () => {
        const [notice, list] = await drawn(false);

        expect(notice?.type).toBe(VerifyEmailNotice);
        expect(notice?.props.userId).toBe('reader-a');
        expect(list?.type).toBe(ReaderListPage);
    });

    test.each([
        ['verified', true, undefined],
        ['who dismissed it here', false, 'reader-a'],
    ] as const)('a reader %s gets only the list', async (_who, emailVerified, dismissedBy) => {
        expect((await drawn(emailVerified, dismissedBy)).map((child) => child.type)).toEqual([ReaderListPage]);
    });

    test('a new reader without feeds goes to the welcome, until they have seen it', async () => {
        api.answer('GET', '/api/auth/get-session', ...Array.from({ length: 2 }, () => ({ body: { session: {}, user: { id: 'reader-a', name: 'Ada', email: 'ada@example.com', emailVerified: true } } })));
        api.answer('GET', '/api/items', { body: PAGE }, { body: PAGE });
        api.answer('GET', '/api/preferences', { body: PREFERENCES }, { body: { preferences: { ...PREFERENCES.preferences, seen: ['welcome'] } } });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [] } }, { body: { subscriptions: [] } });

        const error = await renderPageBody(AllItemsPage()).catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain(';/welcome;');
        expect(await renderPageBody(AllItemsPage())).toHaveProperty('props');
    });

    test("another reader's dismissal doesn't hide it", async () => {
        expect((await drawn(false, 'reader-b'))[0]?.type).toBe(VerifyEmailNotice);
    });
});
