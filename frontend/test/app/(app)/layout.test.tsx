// Neither the reader's nor the guest's pages are for search engines (noindex, nofollow); the shell is the guest's
// without a session cookie and the reader's with one, and the guest's starts from the catalogue's feeds.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import type { DayOptions } from '../../../src/features/items/day-groups';
import type { GuestLists } from '../../../src/features/guest/guest-library';
import { stubApi, type ApiStub, type StubAnswer } from '../../helpers/api';
import '../../helpers/navigation';
import { request } from '../../helpers/request-headers';

mock.module('server-only', () => ({}));

// cacheLife() refuses to run outside a Cache Components build.
const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: AppLayout, metadata } = await import('../../../src/app/(app)/layout');
const { GuestShell } = await import('../../../src/app/(app)/_components/guest-shell');
const { layoutSources, resolveLayout } = await import('../../../src/app/(app)/_lib/resolve-layout');

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';

const FEED = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', title: 'BBC News', slug: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', categoryId: 'world-news', siteUrl: 'https://bbc.co.uk', iconUrl: null, description: '', isFailing: false };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    request.cookie = '';
    request.userAgent = '';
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

    test('a guest on a phone still starts with the list', async () => {
        request.userAgent = IPHONE;
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [FEED] } });

        const { preferences, categories, subscriptions } = await (await guestShell()).props.lists;
        const sources = layoutSources({ preferences, categories: categories!, subscriptions: subscriptions! }, 'media');

        expect(resolveLayout({ kind: 'all' }, sources).layout).toBe('list');
        expect(resolveLayout({ kind: 'category', id: FEED.categoryId }, sources).layout).toBe('list');
        expect(resolveLayout({ kind: 'feed', id: FEED.id }, sources).layout).toBe('list');
    });

    test('draws the reader shell with one', async () => {
        request.cookie = 'better-auth.session_token=abc';

        const shell = await shellFor();

        expect(shell.type === GuestShell).toBe(false);
        expect((shell.type as { name: string }).name).toBe('Reader');
    });

    test.each([
        ['an iPhone', IPHONE, 'media'],
        ['an Android phone', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 'media'],
        ['an iPad', 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1', 'list'],
        ['an Android tablet', 'Mozilla/5.0 (Linux; Android 13; SM-X906C) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'list'],
        ['a computer', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'list'],
        ['a browser that says nothing', '', 'list'],
    ])('a reader on %s starts with the layout for it', async (_device, userAgent, startLayout) => {
        request.cookie = 'better-auth.session_token=abc';
        request.userAgent = userAgent;
        api.answer('GET', /^\/api\//, {}, {}, {}, {});

        const reader = await shellFor();
        const shell = (await reader.type(reader.props)) as ReactElement<{ lists: Promise<{ startLayout: string }> }>;

        expect((await shell.props.lists).startLayout).toBe(startLayout);
    });

    test.each<[string, string, DayOptions | null]>([
        ['the reader’s own zone once a visit has told it', '; frontpage-days=Europe/Berlin|de|1', { timeZone: 'Europe/Berlin', locale: 'de', weekStart: 1 }],
        ['no zone before that', '', null],
    ])('gives the lists %s', async (_what, cookie, options) => {
        request.cookie = `better-auth.session_token=abc${cookie}`;
        api.answer('GET', /^\/api\//, {}, {}, {}, {});

        const reader = await shellFor();
        const shell = (await reader.type(reader.props)) as ReactElement<{ lists: Promise<{ days: DayOptions | null }> }>;

        expect((await shell.props.lists).days).toEqual(options);
    });

    test.each([
        ['whose email isn’t verified', false, null, 'reader-a'],
        ['who closed that notice', false, 'reader-a', null],
        ['whose email is verified', true, null, null],
    ])('says of a reader %s whether “Verify your email” is still open, for the tour', async (_who, emailVerified, closedBy, verifyFor) => {
        request.cookie = `better-auth.session_token=abc${closedBy ? `; frontpage-verify-dismissed=${closedBy}` : ''}`;
        api.answer('GET', '/api/auth/get-session', { body: { session: {}, user: { id: 'reader-a', name: 'Ada', email: 'ada@example.com', emailVerified } } });
        api.answer('GET', /^\/api\//, {}, {}, {});

        const reader = await shellFor();
        const shell = (await reader.type(reader.props)) as ReactElement<{ lists: Promise<{ verifyFor: string | null }> }>;

        expect((await shell.props.lists).verifyFor).toBe(verifyFor);
    });

    // One cache per account: another reader in the same tab must never see this one's lists.
    describe('the key a reader’s lists are kept under', () => {
        async function readerKey(session: StubAnswer) {
            request.cookie = 'better-auth.session_token=abc';
            api.answer('GET', '/api/auth/get-session', session);
            api.answer('GET', /^\/api\/(categories|subscriptions|preferences)$/, {}, {}, {});

            const reader = await shellFor();
            const shell = (await reader.type(reader.props)) as ReactElement<{ lists: Promise<{ readerKey: string }> }>;

            return (await shell.props.lists).readerKey;
        }

        test('is the account’s own', async () => {
            expect(await readerKey({ body: { session: {}, user: { id: 'reader-a', name: 'Ada', email: 'ada@example.com', emailVerified: true } } })).toBe('reader-a');
        });

        test('is a new one each time while the account isn’t known', async () => {
            const [first, second] = [await readerKey({ status: 500 }), await readerKey({ status: 500 })];

            expect(first).toStartWith('unknown:');
            expect(second).toStartWith('unknown:');
            expect(second).not.toBe(first);
        });
    });
});
