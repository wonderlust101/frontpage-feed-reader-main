// An article of a catalogue feed, on Discover: sign-in first (and back here after), then the feed by its slug and its own
// article. What isn't there is not found, and a read that failed goes to the browser to try again.

import '../../../../../helpers/navigation';
import '../../../../../helpers/popover';
import type { GuestFeedSummary } from '@frontpage/shared';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import { stubApi, type ApiStub, type StubAnswer } from '../../../../../helpers/api';
import { renderPageBody } from '../../../../../helpers/page-body';
import { request } from '../../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {}, prefetch: async () => {} }));
process.env.API_URL = 'http://api.test';

const { default: DiscoverArticlePage, generateMetadata } = await import('../../../../../../src/app/(app)/discover/[feed]/[article]/page');
const { UnfollowedReader } = await import('../../../../../../src/app/(app)/discover/_components/unfollowed-reader');

const SHORT_ID = 'x7Kp2mQa';
const NASA: GuestFeedSummary = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'NASA', slug: 'nasa', categoryId: 'science', siteUrl: 'https://nasa.gov', iconUrl: null, description: 'Space.', isFailing: false };
const SESSION = { user: { id: 'u1', email: 'r@example.test', name: 'R', emailVerified: true }, session: { id: 's1' } };
const ARTICLE = { item: { id: 'i1', shortId: SHORT_ID, title: 'A story', feed: { id: NASA.id } }, newer: null, older: null };
const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

type Drawn = ReactElement<{ feed: GuestFeedSummary; shortId: string; response: Promise<unknown>; pace: string | null; more: { shortId: string }[] }>;

type Part = ReactElement<object, (props: object) => Promise<Drawn>>;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    request.cookie = 'better-auth.session_token=abc';
});

afterEach(() => {
    api.restore();
    request.cookie = '';
});

const COUNTS = { total: { items: 90, unread: 20 }, categories: [], feeds: [{ feedId: NASA.id, categoryId: 'science', items: 90, unread: 20 }] };

// The feed's list, newest first, the open article among them.
const LIST = { items: ['n1', SHORT_ID, 'n2', 'n3', 'n4'].map((shortId) => ({ shortId })), nextCursor: null, asOf: '2026-12-27T00:00:00.000Z', hasPictures: null };

type Answers = Partial<Record<'session' | 'article' | 'counts' | 'list', StubAnswer>>;

function answers({ session = { body: SESSION }, article = { body: ARTICLE }, counts = { body: COUNTS }, list = { body: LIST } }: Answers = {}) {
    api.answer('GET', '/api/auth/get-session', session);
    api.answer('GET', '/api/guest/feeds', ...Array.from({ length: 4 }, () => ({ body: { feeds: [NASA] } })));
    api.answer('GET', `/api/guest/items/${SHORT_ID}`, article);
    api.answer('GET', '/api/guest/items/counts', counts);
    api.answer('GET', '/api/guest/items', list);
}

// The page's checked part: what it draws, or what it throws.
async function open(feed = 'nasa', article = SHORT_ID) {
    const page = DiscoverArticlePage({ params: Promise.resolve({ feed, article }) } as never) as ReactElement;
    const part = ((await renderPageBody(page)) as ReactElement<{ children: Part }>).props.children;

    return part.type(part.props);
}

const digestOf = (part: Promise<unknown>) => part.then(() => '', (caught: { digest?: string }) => caught.digest ?? '');
const titleOf = async (feed: string) => (await generateMetadata({ params: Promise.resolve({ feed, article: SHORT_ID }) } as never)).title;

describe('an article on Discover', () => {
    test('signed out: to sign-in and back here, and the page reads nothing of the catalogue', async () => {
        answers({ session: { body: null } });

        expect(await digestOf(open())).toBe(`NEXT_REDIRECT;replace;/signed-out?next=%2Fdiscover%2Fnasa%2F${SHORT_ID};307;`);
        expect(api.requests.map((sent) => sent.path)).toEqual(['/api/auth/get-session']);
    });

    test('hands the feed and its article to the reading page, read without the cookie', async () => {
        answers();

        const page = await open();

        expect(page.type as unknown).toBe(UnfollowedReader);
        expect(page.props.feed).toEqual(NASA);
        expect(await page.props.response).toEqual(ARTICLE);
        expect(api.requests.filter((sent) => sent.path.startsWith('/api/guest')).every((sent) => sent.cookie === null)).toBeTrue();
    });

    test('an unknown feed, or an address that is no short id, is not found', async () => {
        answers();
        await expect(open('nope')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');

        answers();
        await expect(open('nasa', ARTICLE.item.id)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect(api.requests.some((sent) => sent.path.startsWith('/api/guest/items/'))).toBeFalse();
    });

    // Else Follow would stand beside the wrong name.
    test("another feed's article is not found under this one", async () => {
        answers({ article: { body: { ...ARTICLE, item: { ...ARTICLE.item, feed: { id: 'f-verge' } } } } });

        await expect(open()).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });

    test('an article that has gone is the reading page\'s own calm answer; a failed read is the browser\'s to try again', async () => {
        answers({ article: { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } } });
        expect(await (await open()).props.response).toBeNull();

        api.restore();
        api = stubApi();
        answers({ article: SERVER_ERROR });
        expect(await (await open()).props.response).toBeUndefined();
    });

    test("hands on the feed's three newest others; without them the article still opens", async () => {
        answers();
        expect((await open()).props.more.map((story) => story.shortId)).toEqual(['n1', 'n2', 'n3']);

        api.restore();
        api = stubApi();
        answers({ list: SERVER_ERROR });

        const page = await open();

        expect(page.props.more).toEqual([]);
        expect(await page.props.response).toEqual(ARTICLE);
    });

    test('says how often the feed posts, and does without when the count fails', async () => {
        answers();
        expect((await open()).props.pace).toBe('About 3 articles a day');

        api.restore();
        api = stubApi();
        answers({ counts: SERVER_ERROR });
        expect((await open()).props.pace).toBeNull();
    });

    test('the tab has the article\'s title, or says it is missing', async () => {
        answers();

        expect(await titleOf('nasa')).toBe('A story');
        expect(await titleOf('nope')).toBe('This Article Isn’t Here');

        api.restore();
        api = stubApi();
        answers({ article: { body: { ...ARTICLE, item: { ...ARTICLE.item, feed: { id: 'f-verge' } } } } });
        expect(await titleOf('nasa')).toBe('This Article Isn’t Here');
    });
});
