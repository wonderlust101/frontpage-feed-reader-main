// Neither the reader's nor the guest's pages are for search engines (noindex, nofollow); the shell is the guest's
// without a session cookie and the reader's with one, and the guest's starts from the catalogue's feeds.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import type { GuestLists } from '../../../src/features/guest/guest-library';
import { stubApi, type ApiStub } from '../../helpers/api';
import '../../helpers/navigation';
import { request } from '../../helpers/request-headers';

mock.module('server-only', () => ({}));

// cacheLife() refuses to run outside a Cache Components build.
const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: AppLayout, metadata } = await import('../../../src/app/(app)/layout');
const { GuestShell } = await import('../../../src/app/(app)/_components/guest-shell');

const FEED = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null, description: '', isFailing: false };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    request.cookie = '';
    api.restore();
});

type Part = ReactElement<{ children: unknown }, (props: object) => ReactElement | Promise<ReactElement>>;

// The layout is a <Suspense> around the part that reads the cookie; that part answers the shell it picked.
async function shellFor() {
    const frame = AppLayout({ children: null } as never) as ReactElement<{ children: Part }>;
    const visitor = frame.props.children;

    return (await visitor.type(visitor.props)) as Part;
}

// The guest's part, unwrapped to the GuestShell it draws.
async function guestShell() {
    const guest = await shellFor();

    return (await guest.type(guest.props)) as ReactElement<{ lists: Promise<GuestLists> }>;
}

describe('app layout', () => {
    test('is noindex, nofollow', () => {
        expect(metadata.robots).toEqual({ index: false, follow: false });
    });

    test('draws the guest shell without a session cookie, keyed as the guest\'s own', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } });

        const shell = await guestShell();

        expect(shell.type).toBe(GuestShell);
        expect(shell.key).toBe('guest');
        await shell.props.lists;
    });

    test('the guest\'s lists are built from the catalogue\'s feeds, read without a cookie', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } });

        const lists = await (await guestShell()).props.lists;

        expect(lists.feeds).toEqual({ feeds: [FEED] });
        expect(lists.subscriptions?.subscriptions.map((feed) => [feed.feedId, feed.health])).toEqual([[FEED.id, 'active']]);
        expect(api.requests[0]?.cookie).toBeNull();
    });

    test('a failed read of the feeds leaves the lists out rather than throwing', async () => {
        api.answer('GET', '/api/guest/feeds', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        const lists = await (await guestShell()).props.lists;

        expect(lists.feeds).toBeNull();
        expect(lists.categories).toBeNull();
        expect(lists.subscriptions).toBeNull();
        expect(lists.preferences.preferences.layout).toBe('list');
    });

    test('draws the reader shell with one', async () => {
        request.cookie = 'better-auth.session_token=abc';

        const shell = await shellFor();

        expect(shell.type === GuestShell).toBe(false);
        expect((shell.type as { name: string }).name).toBe('Reader');
    });
});
