// A feed's address: a guest sees a catalogue feed (titled from the guest feeds) or not found, and a failed read of the
// feeds throws to the error page; an ended session goes through /signed-out and back.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import type { ListPageProps } from '../../../../../src/app/(app)/_components/list-frame';
import { SectionSwitch } from '../../../../../src/components/app-shell/section-switch';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import '../../../../helpers/navigation';
import { renderPageBody } from '../../../../helpers/page-body';
import { CATEGORY_LIST, subscription, SUBSCRIPTION_LIST } from '../../../../helpers/reader';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: FeedPage, generateMetadata } = await import('../../../../../src/app/(app)/feed/[slug]/page');
const { GuestListPage } = await import('../../../../../src/app/(app)/_components/guest-list-page');
const { ReaderListPage } = await import('../../../../../src/app/(app)/_components/reader-list-page');

const FEED = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: 'bbc-news', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null };

const PAGE = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

afterEach(() => {
    request.cookie = '';
});

async function open(slug: string) {
    return (await renderPageBody(FeedPage({ params: Promise.resolve({ slug }) } as never) as never)) as ReactElement<ListPageProps>;
}

test('has the section tabs first, outside what waits for the visitor', () => {
    expect(FeedPage({ params: Promise.resolve({ slug: 'nasa' }) } as never).props.children[0].type).toBe(SectionSwitch);
});

describe('feed page, for a guest', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
    });

    afterEach(() => api.restore());

    test('shows a catalogue feed with its catalogue title, its category\'s colour and the public first page', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } }, { body: { feeds: [FEED] } });
        api.answer('GET', '/api/guest/items', { body: PAGE });

        const page = await open(FEED.slug);

        expect(page.type).toBe(GuestListPage);
        expect(page.props.scope).toEqual({ kind: 'feed', id: FEED.id, slug: FEED.slug });
        expect(page.props.title).toBe('BBC News');
        expect(page.props.color).toStartWith('var(--category-world-news, ');
        expect(await page.props.firstPage).toEqual(PAGE);
        expect((await generateMetadata({ params: Promise.resolve({ slug: FEED.slug }) } as never)).title).toBe('BBC News');
    });

    test('with Unread only, has no first page', async () => {
        request.cookie = 'frontpage-unread-only=1';
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } });

        const page = await open(FEED.slug);

        expect(page.props.unreadOnly).toBeTrue();
        expect(await page.props.firstPage).toBeNull();
        expect(api.requests.map((request) => request.path)).toEqual(['/api/guest/feeds']);
    });

    test('is not found for a feed outside the catalogue, or its old id address', async () => {
        api.answer('GET', '/api/guest/feeds', ...Array.from({ length: 3 }, () => ({ body: { feeds: [FEED] } })));

        await expect(open('the-verge')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        await expect(open(FEED.id)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect((await generateMetadata({ params: Promise.resolve({ slug: 'f1' }) } as never)).title).toBe('This Feed Isn’t Here');
    });

    test('throws when the feeds can\'t be read, rather than calling the feed missing', async () => {
        api.answer('GET', '/api/guest/feeds', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        await expect(open(FEED.slug)).rejects.toThrow('500');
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

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Ffeed%2Ff1');
    });

    // The sign-in check alone knows where to go; the feeds, refused too, may answer first.
    test('with an ended session it does so too when the feeds are refused first', async () => {
        api.answer('GET', '/api/auth/get-session', { held: true, status: 401 });
        api.answer('GET', /.*/, ...Array.from({ length: 6 }, () => ({ status: 401 })));

        const opened = open('f1').catch((caught: { digest?: string }) => caught);

        await Bun.sleep(5);
        api.release();

        expect((await opened as { digest?: string }).digest).toContain('/signed-out?next=%2Ffeed%2Ff1');
    });

    const SESSION = { body: { session: {}, user: { id: 'reader-a', name: 'Ada', email: 'ada@example.com', emailVerified: true } } };

    // The address holds the slug; the articles are asked for by the feed's id, not the subscription's.
    test('shows a feed they follow in its category’s colour, with its first page', async () => {
        api.answer('GET', '/api/auth/get-session', SESSION);
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [{ ...subscription('s-1', 'f-1', 'NASA', 'design'), slug: 'nasa' }] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/items', { body: PAGE });

        const page = await open('nasa');

        expect(page.type).toBe(ReaderListPage);
        expect(page.props).toMatchObject({ scope: { kind: 'feed', id: 'f-1', slug: 'nasa' }, title: 'NASA', color: 'var(--color-field-sky)', unreadOnly: false });
        expect(await page.props.firstPage).toEqual(PAGE);
        expect(asked('/api/items')).toEqual(['feed=f-1']);
    });

    test('one they don’t follow is not found, and no articles are asked for', async () => {
        api.answer('GET', '/api/auth/get-session', SESSION);
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });

        await expect(open('knitting-daily')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect(asked('/api/items')).toEqual([]);
    });

    const asked = (path: string) => api.requests.flatMap((sent, index) => (sent.path === path ? [api.queries[index]] : []));
});
