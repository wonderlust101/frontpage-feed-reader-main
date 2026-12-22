// An article in a feed's list: the feed is found by its slug (a guest's catalogue feed, or one the reader follows), never
// by its id, and the tab is titled only when the address is the article's own short id.

import type { ReactElement } from 'react';
import type { ItemScope } from '../../../../../../src/features/items/items-query';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import '../../../../../helpers/navigation';
import { renderPageBody } from '../../../../../helpers/page-body';
import { subscription } from '../../../../../helpers/reader';
import { request } from '../../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {}, prefetch: async () => {} }));
process.env.API_URL = 'http://api.test';

const { default: FeedArticlePage, generateMetadata } = await import('../../../../../../src/app/(app)/feed/[slug]/[article]/page');

const SHORT_ID = 'x7Kp2mQa';
const GUEST_FEED = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: 'bbc-news', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null };
const FOLLOWED = { ...subscription('s-verge', 'f-verge', 'The Verge', null), slug: 'the-verge' };

type Route = ReactElement<{ scope: Promise<ItemScope | null>; href?: string; shortId: string }>;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    request.cookie = '';
});

function open(slug: string, article = SHORT_ID) {
    return renderPageBody(FeedArticlePage({ params: Promise.resolve({ slug, article }) } as never) as never) as Promise<Route>;
}

function titleOf(slug: string, article = SHORT_ID) {
    return generateMetadata({ params: Promise.resolve({ slug, article }) } as never).then((metadata) => metadata.title);
}

describe('feed article page, for a guest', () => {
    beforeEach(() => {
        api.answer('GET', '/api/guest/feeds', ...Array.from({ length: 4 }, () => ({ body: { feeds: [GUEST_FEED] } })));
    });

    test('finds the catalogue feed by its slug; its id, or another slug, is no feed', async () => {
        expect(await (await open('bbc-news')).props.scope).toEqual({ kind: 'feed', id: GUEST_FEED.id, slug: 'bbc-news' });
        expect(await (await open(GUEST_FEED.id)).props.scope).toBeNull();
        expect(await (await open('the-verge')).props.scope).toBeNull();
    });
});

describe('feed article page, for a reader', () => {
    beforeEach(() => {
        request.cookie = 'better-auth.session_token=abc';
        api.answer('GET', '/api/subscriptions', ...Array.from({ length: 4 }, () => ({ body: { subscriptions: [FOLLOWED] } })));
    });

    test('finds the followed feed by its slug, and comes back to this address after signing in', async () => {
        // The article's read starts beside the feed's lookup.
        api.answer('GET', `/api/items/${SHORT_ID}`, { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } });

        const route = await open('the-verge');

        expect(await route.props.scope).toEqual({ kind: 'feed', id: 'f-verge', slug: 'the-verge' });
        expect(route.props.href).toBe(`/feed/the-verge/${SHORT_ID}`);
        expect(await (await open('f-verge')).props.scope).toBeNull();
    });

    test('titles the tab with the article only when the address is its short id', async () => {
        const item = { id: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', shortId: SHORT_ID, title: 'A story' };

        api.answer('GET', `/api/items/${SHORT_ID}`, { body: { item, newer: null, older: null } });
        api.answer('GET', `/api/items/${item.id}`, { body: { item, newer: null, older: null } });

        expect(await titleOf('the-verge')).toBe('A story');
        expect(await titleOf('the-verge', item.id)).toBe('Article not found');
    });
});
