// The reader's subscriptions in the browser: how each change lands, and that a rollback only undoes its own attempt.

import type { Subscription, SubscriptionListResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { readerSubscriptionsReducer } from '../../../src/features/subscriptions/reader-subscriptions';
import { subscriptionErrorMessage } from '../../../src/features/subscriptions/subscription-errors';

function subscription(id: string, categoryId: string | null, overrides: Partial<Subscription> = {}): Subscription {
    return {
        id,
        feedId: `feed-${id}`,
        url: `https://${id}.example/feed.xml`,
        title: id.toUpperCase(),
        customTitle: null,
        feedTitle: id.toUpperCase(),
        siteUrl: null,
        iconUrl: null,
        categoryId,
        health: 'active',
        lastSuccessAt: null,
        lastFetchedAt: null,
        lastError: null,
        createdAt: '2026-11-01T10:00:00.000Z',
        pinPosition: null,
        ...overrides,
    };
}

function ready(subscriptions: Subscription[]): SubscriptionListResponse {
    return { subscriptions };
}

function categoriesOf(state: SubscriptionListResponse) {
    return state.subscriptions.map((entry) => [entry.id, entry.categoryId]);
}

describe('readerSubscriptionsReducer', () => {
    test('a move changes only the listed feeds', () => {
        const state = readerSubscriptionsReducer(ready([subscription('a', 'c1'), subscription('b', 'c1')]), { type: 'moved', ids: ['a'], categoryId: null });

        expect(categoriesOf(state)).toEqual([
            ['a', null],
            ['b', 'c1'],
        ]);
    });

    test('a failed move puts back only feeds still where it sent them', () => {
        const moved = readerSubscriptionsReducer(ready([subscription('a', 'c1'), subscription('b', 'c2')]), { type: 'moved', ids: ['a', 'b'], categoryId: 'c3' });
        // Moved again meanwhile: that newer move stays.
        const newer = readerSubscriptionsReducer(moved, { type: 'moved', ids: ['b'], categoryId: 'c4' });
        const state = readerSubscriptionsReducer(newer, {
            type: 'moveFailed',
            attempted: 'c3',
            previous: [
                { id: 'a', categoryId: 'c1' },
                { id: 'b', categoryId: 'c2' },
            ],
        });

        expect(categoriesOf(state)).toEqual([
            ['a', 'c1'],
            ['b', 'c4'],
        ]);
    });

    test('a removal drops the feeds; a restore brings them back once, replacing any copy', () => {
        const removed = readerSubscriptionsReducer(ready([subscription('a', null), subscription('b', null)]), { type: 'removed', ids: ['a'] });
        const restored = readerSubscriptionsReducer(removed, { type: 'restored', subscriptions: [subscription('a', 'c1'), subscription('b', 'c2')] });

        expect(categoriesOf(removed)).toEqual([['b', null]]);
        expect(categoriesOf(restored)).toEqual([
            ['a', 'c1'],
            ['b', 'c2'],
        ]);
    });

    test("a retitle's answer applies only while the attempted title still shows", () => {
        const attempted = readerSubscriptionsReducer(ready([subscription('a', null)]), { type: 'retitled', id: 'a', customTitle: 'B', title: 'B' });
        const newer = readerSubscriptionsReducer(attempted, { type: 'retitled', id: 'a', customTitle: 'C', title: 'C' });
        const back = { type: 'retitleSettled' as const, id: 'a', attempted: 'B', customTitle: null, title: 'Feed a' };

        expect(readerSubscriptionsReducer(attempted, back).subscriptions[0]).toMatchObject({ customTitle: null, title: 'Feed a' });
        expect(readerSubscriptionsReducer(newer, back)).toEqual(newer);
    });

    test('a retitle, deleted categories and placed pins each change only their feeds', () => {
        let state = ready([subscription('a', 'c1'), subscription('b', 'c2')]);

        state = readerSubscriptionsReducer(state, { type: 'retitled', id: 'a', customTitle: 'Mine', title: 'Mine' });
        state = readerSubscriptionsReducer(state, { type: 'uncategorized', categoryIds: ['c2'] });
        state = readerSubscriptionsReducer(state, { type: 'pinsPlaced', placements: [{ id: 'b', pinPosition: 3 }] });

        const changed = state.subscriptions.map(({ id, title, customTitle, categoryId, pinPosition }) => ({ id, title, customTitle, categoryId, pinPosition }));

        expect(changed).toEqual([
            { id: 'a', title: 'Mine', customTitle: 'Mine', categoryId: 'c1', pinPosition: null },
            { id: 'b', title: 'B', customTitle: null, categoryId: null, pinPosition: 3 },
        ]);
    });
});

describe('subscriptionErrorMessage', () => {
    test('blames the connection only when offline, names known codes, and falls back for the rest', () => {
        expect(subscriptionErrorMessage({ status: 0, retryable: true, offline: true })).toContain("You're offline");
        expect(subscriptionErrorMessage({ status: 0, retryable: true })).toContain("isn't answering");
        expect(subscriptionErrorMessage({ status: 409, code: 'subscription_limit_reached', retryable: false })).toBe('2000 feeds is the limit. Unfollow one to make room.');
        expect(subscriptionErrorMessage({ status: 500, retryable: true })).toContain('hiccup on our side');
    });
});
