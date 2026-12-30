// An article read in All Items, by its short id: a guest's public route, or a reader's, which comes back to this address
// after signing in.

import type { ReactElement } from 'react';
import type { ItemScope } from '../../../../../src/features/items/items-query';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import '../../../../helpers/navigation';
import { renderPageBody } from '../../../../helpers/page-body';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {}, prefetch: async () => {} }));
process.env.API_URL = 'http://api.test';

const { default: AllItemsArticlePage, generateMetadata } = await import('../../../../../src/app/(app)/all/[article]/page');
const { GuestReaderRoute, ReaderRoute } = await import('../../../../../src/app/(app)/_components/reader-route');

const SHORT_ID = 'x7Kp2mQa';

type Route = ReactElement<{ scope: Promise<ItemScope | null>; href?: string; shortId: string }>;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    request.cookie = '';
});

function open() {
    return renderPageBody(AllItemsArticlePage({ params: Promise.resolve({ article: SHORT_ID }) } as never) as never) as Promise<Route>;
}

describe('All Items article page', () => {
    test('a guest gets the public route, in All Items', async () => {
        const route = await open();

        expect(route.type).toBe(GuestReaderRoute);
        expect(await route.props.scope).toEqual({ kind: 'all' });
        expect(route.props.shortId).toBe(SHORT_ID);
    });

    test("a reader's route comes back to this address after signing in", async () => {
        request.cookie = 'better-auth.session_token=abc';
        api.answer('GET', `/api/items/${SHORT_ID}`, { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } });

        const route = await open();

        expect(route.type).toBe(ReaderRoute);
        expect(route.props.href).toBe(`/all/${SHORT_ID}`);
    });

    test('titles the tab with the article, or says it isn’t here', async () => {
        const titleOf = () => generateMetadata({ params: Promise.resolve({ article: SHORT_ID }) } as never).then((metadata) => metadata.title);

        request.cookie = 'better-auth.session_token=abc';
        api.answer('GET', `/api/items/${SHORT_ID}`, { body: { item: { shortId: SHORT_ID, title: 'A story' }, newer: null, older: null } });
        expect(await titleOf()).toBe('A story');

        api.answer('GET', `/api/items/${SHORT_ID}`, { status: 500, body: {} });
        expect(await titleOf()).toBe('This Article Isn’t Here');
    });
});
