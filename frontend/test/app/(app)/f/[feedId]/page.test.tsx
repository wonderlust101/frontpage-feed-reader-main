// A feed's address: a guest sees a catalogue feed (titled from the guest feeds) or not found, and a failed read of the
// feeds throws to the error page; an ended session goes through /signed-out and back.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import type { ListPageProps } from '../../../../../src/app/(app)/_components/list-frame';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import '../../../../helpers/navigation';
import { renderPageBody } from '../../../../helpers/page-body';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: FeedPage, generateMetadata } = await import('../../../../../src/app/(app)/f/[feedId]/page');
const { GuestListPage } = await import('../../../../../src/app/(app)/_components/guest-list-page');

const FEED = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null };

const PAGE = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

afterEach(() => {
    request.cookie = '';
});

async function open(feedId: string) {
    return (await renderPageBody(FeedPage({ params: Promise.resolve({ feedId }) } as never) as never)) as ReactElement<ListPageProps>;
}

describe('feed page, for a guest', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
    });

    afterEach(() => api.restore());

    test('shows a catalogue feed with its catalogue title, its category\'s colour and the public first page', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } }, { body: { feeds: [FEED] } });
        api.answer('GET', '/api/guest/items', { body: PAGE });

        const page = await open(FEED.id);

        expect(page.type).toBe(GuestListPage);
        expect(page.props.scope).toEqual({ kind: 'feed', id: FEED.id });
        expect(page.props.title).toBe('BBC News');
        expect(page.props.color).toStartWith('var(--category-world-news, ');
        expect(await page.props.firstPage).toEqual(PAGE);
        expect((await generateMetadata({ params: Promise.resolve({ feedId: FEED.id }) } as never)).title).toBe('BBC News');
    });

    test('with Unread only, has no first page', async () => {
        request.cookie = 'frontpage-unread-only=1';
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } });

        const page = await open(FEED.id);

        expect(page.props.unreadOnly).toBeTrue();
        expect(await page.props.firstPage).toBeNull();
        expect(api.requests.map((request) => request.path)).toEqual(['/api/guest/feeds']);
    });

    test('is not found for a feed outside the catalogue', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } }, { body: { feeds: [FEED] } });

        await expect(open('1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect((await generateMetadata({ params: Promise.resolve({ feedId: 'f1' }) } as never)).title).toBe('Feed not found');
    });

    test('throws when the feeds can\'t be read, rather than calling the feed missing', async () => {
        api.answer('GET', '/api/guest/feeds', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        await expect(open(FEED.id)).rejects.toThrow('500');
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

        const error = await open('f1').catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Ff%2Ff1');
    });
});
