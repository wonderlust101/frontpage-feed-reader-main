// Stands in for the API on a signed-in article page: one reader with one feed and one long article, always the same answers,
// so the browser tests need no database. A reader whose session is `many-feeds` has a full sidebar instead.
// A browser with the cookie `real-api` is passed on to the real API (backend/test/helpers/serve-app.ts), for a whole journey.
// playwright.config.ts starts both.

import type { CategoriesResponse, ItemCountsResponse, ItemResponse, PreferencesResponse, SessionResponse, SubscriptionListResponse } from '@frontpage/shared';

const FEED = { id: 'feed-1', title: 'Orbit Daily', slug: 'orbit-daily', iconUrl: null };
const NOW = '2026-12-01T08:00:00.000Z';
const COUNT = { items: 1, unread: 0 };

const SESSION = {
    user: { id: 'reader-1', name: 'Sam Rivera', email: 'sam@example.test', emailVerified: true, image: null, updatedAt: '2026-12-01T00:00:00.000Z' },
    session: { id: 'session-1' },
} as unknown as SessionResponse;

const COUNTS: ItemCountsResponse = { total: COUNT, categories: [{ ...COUNT, categoryId: null }], feeds: [{ ...COUNT, feedId: FEED.id, categoryId: null }] };

const CATEGORIES: CategoriesResponse = {
    categories: [],
    uncategorized: { unread: 0 },
    feeds: [{ feedId: FEED.id, unread: 0 }],
    unreadTotal: 0,
    itemTotal: 1,
    counts: COUNTS,
};

const SUBSCRIPTIONS: SubscriptionListResponse = {
    subscriptions: [{
        id: 'subscription-1',
        feedId: FEED.id,
        slug: FEED.slug,
        url: 'https://example.test/feed.xml',
        title: FEED.title,
        customTitle: null,
        feedTitle: FEED.title,
        siteUrl: null,
        iconUrl: null,
        categoryId: null,
        health: 'active',
        lastSuccessAt: NOW,
        lastFetchedAt: NOW,
        lastError: null,
        createdAt: NOW,
        pinPosition: null,
        layout: null,
    }],
};

// 14 categories of three feeds each: more than the drawer shows at once.
const MANY_CATEGORIES = Array.from({ length: 14 }, (_, position) => ({ id: `category-${position}`, slug: `category-${position}`, name: `Category ${position}`, color: null, position, pinPosition: null, layout: null, unread: 0 }));

const MANY_SUBSCRIPTIONS: SubscriptionListResponse = {
    subscriptions: Array.from({ length: 14 * 3 }, (_, index) => {
        const title = `Feed ${index}`;

        return { ...SUBSCRIPTIONS.subscriptions[0]!, id: `subscription-${index}`, feedId: `feed-${index}`, slug: `feed-${index}`, title, feedTitle: title, categoryId: `category-${Math.floor(index / 3)}` };
    }),
};

const MANY_COUNTS: ItemCountsResponse = {
    total: COUNT,
    categories: MANY_CATEGORIES.map(({ id }) => ({ ...COUNT, categoryId: id })),
    feeds: MANY_SUBSCRIPTIONS.subscriptions.map(({ feedId, categoryId }) => ({ ...COUNT, feedId, categoryId })),
};

const PREFERENCES: PreferencesResponse = { preferences: { layout: 'list', uncategorizedLayout: null, isLayoutPicked: true, seen: ['welcome', 'tour-front-page'] } };

const ARTICLE: ItemResponse = {
    item: {
        id: 'item-1',
        shortId: 'x7Kp2mQa',
        feed: { ...FEED, categoryId: null, health: 'active', language: null },
        title: 'A Long Look at the Night Sky',
        url: 'https://example.test/night-sky',
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: NOW,
        sortAt: NOW,
        firstSeenAt: NOW,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: true,
        contentHtml: '<p>The stars were out, and nobody was in a hurry to go home.</p>'.repeat(60),
        updatedAt: null,
        readingMinutes: 4,
    },
    newer: null,
    older: null,
};

const ANSWERS: Record<string, unknown> = {
    '/api/auth/get-session': SESSION,
    '/api/categories': CATEGORIES,
    '/api/subscriptions': SUBSCRIPTIONS,
    '/api/preferences': PREFERENCES,
    [`/api/items/${ARTICLE.item.shortId}`]: ARTICLE,
};

const MANY_FEEDS: Record<string, unknown> = {
    ...ANSWERS,
    '/api/categories': { ...CATEGORIES, categories: MANY_CATEGORIES, feeds: MANY_COUNTS.feeds, counts: MANY_COUNTS },
    '/api/subscriptions': MANY_SUBSCRIPTIONS,
    '/api/subscriptions/category': {},
};

const REAL_API = process.env.REAL_API ?? 'http://127.0.0.1:3221';

Bun.serve({
    hostname: '127.0.0.1',
    port: Number(process.env.PORT ?? 3220),
    fetch(request) {
        if (request.headers.get('Cookie')?.includes('real-api=1')) {
            const { pathname, search } = new URL(request.url);

            return fetch(new Request(`${REAL_API}${pathname}${search}`, request), { redirect: 'manual' });
        }

        const answers = request.headers.get('Cookie')?.includes('session_token=many-feeds') ? MANY_FEEDS : ANSWERS;
        const answer = answers[new URL(request.url).pathname];
        const headers = {
            'Access-Control-Allow-Origin': request.headers.get('Origin') ?? '*',
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'GET, PATCH, PUT, POST',
        };

        if (request.method === 'OPTIONS')
            return new Response(null, { status: 204, headers });

        return Response.json(answer ?? { error: { code: 'not_found', message: '', retryable: false } }, { status: answer ? 200 : 404, headers });
    },
});
