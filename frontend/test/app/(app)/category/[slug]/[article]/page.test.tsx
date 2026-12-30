// An article in a category's list: the category is found by its slug (a guest's catalogue category, or the reader's own,
// Uncategorized built in), and the reader's route comes back to this address after signing in.

import type { ReactElement } from 'react';
import type { ItemScope } from '../../../../../../src/features/items/items-query';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import '../../../../../helpers/navigation';
import { renderPageBody } from '../../../../../helpers/page-body';
import { request } from '../../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {}, prefetch: async () => {} }));
process.env.API_URL = 'http://api.test';

const { default: CategoryArticlePage, generateMetadata } = await import('../../../../../../src/app/(app)/category/[slug]/[article]/page');
const { GUEST_CATEGORIES } = await import('../../../../../../src/features/categories/guest-categories');

const SHORT_ID = 'x7Kp2mQa';
const NOT_FOUND = { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } };

type Route = ReactElement<{ scope: Promise<ItemScope | null>; href?: string }>;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    request.cookie = '';
});

function open(slug: string) {
    return renderPageBody(CategoryArticlePage({ params: Promise.resolve({ slug, article: SHORT_ID }) } as never) as never) as Promise<Route>;
}

describe('category article page', () => {
    test('a guest: a catalogue category by its slug; any other is no category', async () => {
        const [category] = GUEST_CATEGORIES;

        expect(await (await open(category!.id)).props.scope).toEqual({ kind: 'category', id: category!.id, slug: category!.id });
        expect(await (await open('knitting')).props.scope).toBeNull();
    });

    test('a reader: Uncategorized needs no lookup, and the address to come back to is this one', async () => {
        request.cookie = 'better-auth.session_token=abc';
        api.answer('GET', `/api/items/${SHORT_ID}`, NOT_FOUND);

        const route = await open('uncategorized');

        expect(await route.props.scope).toEqual({ kind: 'category', id: 'uncategorized', slug: 'uncategorized' });
        expect(route.props.href).toBe(`/category/uncategorized/${SHORT_ID}`);
    });

    test('titles the tab with the article, or says it isn’t here', async () => {
        const titleOf = async (slug: string) => (await generateMetadata({ params: Promise.resolve({ slug, article: SHORT_ID }) } as never)).title;

        request.cookie = 'better-auth.session_token=abc';
        api.answer('GET', `/api/items/${SHORT_ID}`, { body: { item: { shortId: SHORT_ID, title: 'A story' }, newer: null, older: null } });
        expect(await titleOf('uncategorized')).toBe('A story');

        api.answer('GET', '/api/categories/knitting', { status: 404, body: { error: { code: 'category_not_found', message: '', retryable: false } } });
        expect(await titleOf('knitting')).toBe('This Article Isn’t Here');
    });
});
