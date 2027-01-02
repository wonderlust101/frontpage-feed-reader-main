// The article routes' server part. A guest's: the public read checked (a missing article is the gone state, a list
// outside the catalogue not found, a failed read thrown), then the shared reader. A reader's: a gone list redirects.

import '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { GuestFeedSummary, ItemDetail, ItemResponse } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement, ReactNode } from 'react';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { request } from '../../../helpers/request-headers';
import type { ItemScope } from '../../../../src/features/items/items-query';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { GuestReaderRoute, ReaderRoute } = await import('../../../../src/app/(app)/_components/reader-route');
const { ReaderPage } = await import('../../../../src/app/(app)/_components/reader-page');
const { AccountOffer } = await import('../../../../src/features/auth/components/account-offer');
const { GuestShell } = await import('../../../../src/app/(app)/_components/guest-shell');
const { guestLists } = await import('../../../../src/features/guest/guest-library');
const { parseGuestLayouts } = await import('../../../../src/features/guest/guest-layouts');
const { READ_MARKS_KEY } = await import('../../../../src/features/guest/read-marks');

withDom();

const FEED: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null, description: '', isFailing: false };

const ITEM_ID = '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32';

// The article's address part.
const SHORT_ID = 'x7Kp2mQa';

const WORLD_NEWS = { kind: 'category', id: 'world-news', slug: 'world-news' } as const;

const NOW = new Date().toISOString();

const DETAIL: ItemDetail = {
    id: ITEM_ID,
    shortId: SHORT_ID,
    feed: { id: FEED.id, title: FEED.title, slug: FEED.id, categoryId: FEED.categoryId, iconUrl: null, health: 'active', language: null },
    title: 'A story',
    url: 'https://bbc.co.uk/story',
    author: null,
    summary: '',
    imageUrl: null,
    publishedAt: NOW,
    sortAt: NOW,
    firstSeenAt: NOW,
    hasFullContent: true,
    isLinkOnly: false,
    discussionUrl: null,
    isRead: false,
    contentHtml: '<p>The story</p>',
    updatedAt: null,
    readingMinutes: 2,
};

const ARTICLE: ItemResponse = { item: DETAIL, newer: null, older: null };

type Part = ReactElement<{ scope: ItemScope; shortId: string }, (props: object) => Promise<ReactElement<{ response: Promise<ItemResponse | null> }>>>;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    localStorage.clear();
});

afterEach(() => {
    api.restore();
    localStorage.clear();
});

// The route's server part, inside its loading boundary: what it draws, or what it throws.
function serverPart(shortId: string, scope: ItemScope | null = WORLD_NEWS, href = `/category/world-news/${shortId}`) {
    const route = GuestReaderRoute({ href: href as never, scope: Promise.resolve(scope), shortId }) as ReactElement<{ children: Part }>;
    const part = route.props.children;

    return part.type(part.props);
}

function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

function Guest({ children }: { children: ReactNode }) {
    const lists = settled(guestLists({ feeds: [FEED] }, parseGuestLayouts(undefined)));

    return (
        <GuestShell lists={lists} sections={[]} sources={[]} account={null} headerEnd={null}>
            {children}
        </GuestShell>
    );
}

// The list is refused too then, and may say so first; the sign-in check alone knows where to go.
test('a reader whose session has ended goes through /signed-out, though their list fails first', async () => {
    request.cookie = 'better-auth.session_token=abc';
    api.answer('GET', '/api/auth/get-session', { held: true, status: 401 });

    const route = ReaderRoute({
        href: `/feed/nasa/${SHORT_ID}` as never,
        scope: Promise.reject(new Error('Subscriptions could not be read')),
        shortId: SHORT_ID,
        response: Promise.resolve(null),
    }) as ReactElement<{ children: Part }>;
    const part = route.props.children;
    const drawn = part.type(part.props).catch((caught: { digest?: string }) => caught);

    await Bun.sleep(5);
    api.release();
    request.cookie = '';

    expect((await drawn as { digest?: string }).digest).toContain(`/signed-out?next=%2Ffeed%2Fnasa%2F${SHORT_ID}`);
});

describe('GuestReaderRoute', () => {
    test('reads the article without a cookie and hands it to the shared reader, with no Reading page link', async () => {
        api.answer('GET', `/api/guest/items/${SHORT_ID}`, { body: ARTICLE });

        const page = await serverPart(SHORT_ID);

        expect(page.type).toBe(ReaderPage);
        expect(await page.props.response).toEqual(ARTICLE);
        expect('settingsLink' in page.props).toBeFalse();
        expect((page.props as { afterEnd?: ReactElement }).afterEnd?.type).toBe(AccountOffer);
        expect(api.requests).toEqual([{ method: 'GET', path: `/api/guest/items/${SHORT_ID}`, body: undefined, cookie: null }]);
    });

    // Articles leave guest pages after 30 days, so old shared links land here: the reader's calm "gone" state, not a 404.
    test('hands the reader no article when the API has none in the list', async () => {
        api.answer('GET', `/api/guest/items/${SHORT_ID}`, { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } });

        const page = await serverPart(SHORT_ID);

        expect(page.type).toBe(ReaderPage);
        expect(await page.props.response).toBeNull();
        expect(api.requests).toHaveLength(1);
    });

    test("is not found for an address that isn't a short id (an old id), asking the API nothing", async () => {
        for (const address of [ITEM_ID, 'not-an-id'])
            await expect(serverPart(address)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');

        expect(api.requests).toHaveLength(0);
    });

    test('a catalogue feed whose title (and so slug) changed: its old links open the article in the feed, told why', async () => {
        api.answer('GET', `/api/guest/items/${SHORT_ID}`, { body: { ...ARTICLE, item: { ...DETAIL, feed: { ...DETAIL.feed, slug: 'bbc-world' } } } });

        const redirected = await serverPart(SHORT_ID, null, `/feed/bbc-news/${SHORT_ID}`).then(() => '', (caught: { digest?: string }) => caught.digest ?? '');

        expect(redirected).toBe(`NEXT_REDIRECT;replace;/feed/bbc-world/${SHORT_ID}?moved=feed;307;`);
    });

    test('is not found when the address names no catalogue list and the article is not in the catalogue', async () => {
        api.answer('GET', `/api/guest/items/${SHORT_ID}`, { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } });

        await expect(serverPart(SHORT_ID, null)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });

    test('a gone article says why in a guest\'s words, in the reader', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: { total: { items: 1, unread: 1 }, categories: [], feeds: [] } });
        api.answer('GET', '/api/guest/items', { body: { items: [], nextCursor: null, asOf: NOW, hasPictures: false } });

        await act(async () => {
            render(
                <Guest>
                    <ReaderPage scope={WORLD_NEWS} shortId={SHORT_ID} response={settled(null)} />
                </Guest>,
            );
        });

        expect(screen.getByRole('heading', { level: 1, name: 'This Article Isn’t Here' })).toBeTruthy();
        expect(screen.getByText(/30 days/)).toBeTruthy();
        expect(screen.queryByText(/unsubscribed/)).toBeNull();
    });

    test('throws a failed read to the error page', async () => {
        api.answer('GET', `/api/guest/items/${SHORT_ID}`, { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        await expect(serverPart(SHORT_ID)).rejects.toThrow('500');
    });

    test('the guest reader marks the article read on this device, and its Aa has no Reading page link', async () => {
        api.answer('GET', '/api/guest/items/counts', { body: { total: { items: 1, unread: 1 }, categories: [], feeds: [] } });

        await act(async () => {
            render(
                <Guest>
                    <ReaderPage scope={WORLD_NEWS} shortId={SHORT_ID} response={settled(ARTICLE)} />
                </Guest>,
            );
        });

        await waitFor(() => expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? '{}').marks?.[ITEM_ID]?.isRead === true).toBeTrue());
        expect(screen.getAllByRole('button', { name: /^Aa Text/ }).length > 0).toBeTrue();
        expect(screen.queryByText('All Reading Settings')).toBeNull();
    });
});

describe('ReaderRoute, for a reader', () => {
    const SESSION = { user: { id: 'u1', email: 'r@example.test', name: 'R', emailVerified: true }, session: { id: 's1' } };
    // The article, read in All Items: its feed's slug is where a gone list sends it.
    const IN_ALL: ItemResponse = { item: { ...DETAIL, feed: { ...DETAIL.feed, slug: 'bbc-news' } }, newer: null, older: null };

    beforeEach(() => {
        request.cookie = 'better-auth.session_token=abc';
        api.answer('GET', '/api/auth/get-session', { body: SESSION });
    });

    afterEach(() => {
        request.cookie = '';
    });

    // The route's server part for a list the address names (null: none of the reader's), with the read already given.
    function readerPart(href: string, scope: ItemScope | null, read: ItemResponse | null = null, shortId = SHORT_ID) {
        const route = ReaderRoute({ href: href as never, scope: Promise.resolve(scope), shortId, response: Promise.resolve(read) }) as ReactElement<{
            children: ReactElement<object, (props: object) => Promise<ReactElement>>;
        }>;
        const part = route.props.children;

        return part.type(part.props);
    }

    // A redirect names its target in its digest.
    const digestOf = (part: Promise<unknown>) => part.then(() => '', (caught: { digest?: string }) => caught.digest ?? '');

    test('a category that\'s gone: the article opens in its feed, which is told why, by a temporary redirect (the old slug may be reused)', async () => {
        api.answer('GET', `/api/items/${SHORT_ID}`, { body: IN_ALL });

        expect(await digestOf(readerPart(`/category/old-name/${SHORT_ID}`, null))).toBe(`NEXT_REDIRECT;replace;/feed/bbc-news/${SHORT_ID}?moved=category;307;`);
    });

    test('a feed renamed: the same, told it was the feed', async () => {
        api.answer('GET', `/api/items/${SHORT_ID}`, { body: IN_ALL });

        expect(await digestOf(readerPart(`/feed/old-name/${SHORT_ID}`, null))).toBe(`NEXT_REDIRECT;replace;/feed/bbc-news/${SHORT_ID}?moved=feed;307;`);
    });

    test('a gone list and an article that isn\'t the reader\'s (its feed unfollowed): not found', async () => {
        api.answer('GET', `/api/items/${SHORT_ID}`, { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } });

        await expect(readerPart(`/category/old-name/${SHORT_ID}`, null)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });

    test('a gone list whose article read fails throws to the error page, rather than calling it missing', async () => {
        api.answer('GET', `/api/items/${SHORT_ID}`, { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        await expect(readerPart(`/category/old-name/${SHORT_ID}`, null)).rejects.toThrow('500');
    });

    test("an address that isn't a short id (an old UUID) is not found, even when the read failed and a gone list would redirect", async () => {
        await expect(readerPart(`/all/${ITEM_ID}`, { kind: 'all' }, null, ITEM_ID)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        api.answer('GET', '/api/auth/get-session', { body: SESSION });
        await expect(readerPart(`/category/old-name/${ITEM_ID}`, null, null, ITEM_ID)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect(api.requests.filter((sent) => sent.path.startsWith('/api/items'))).toEqual([]);
    });

    test('a live list read by the article\'s id, not its short id: not found, with no redirect', async () => {
        await expect(readerPart(`/feed/bbc-news/${SHORT_ID}`, { kind: 'feed', id: FEED.id, slug: 'bbc-news' }, { ...IN_ALL, item: { ...IN_ALL.item, shortId: 'Zz9yX8wV' } })).rejects.toThrow(
            'NEXT_HTTP_ERROR_FALLBACK;404',
        );
        expect(api.requests.filter((sent) => sent.path.startsWith('/api/items'))).toEqual([]);
    });
});
