// The reader's subscriptions in the browser: how each change lands, and that a rollback only undoes its own attempt.

import type { Subscription, SubscriptionListResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { readerSubscriptionsReducer } from '../../../src/features/subscriptions/reader-subscriptions';

function subscription(id: string, categoryId: string | null, overrides: Partial<Subscription> = {}): Subscription {
    return {
        id,
        feedId: `feed-${id}`,
        slug: `feed-${id}`,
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
        layout: null,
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

    test("a saved retitle takes the server's slug", () => {
        const attempted = readerSubscriptionsReducer(ready([subscription('a', null)]), { type: 'retitled', id: 'a', customTitle: 'The Verge', title: 'The Verge' });
        const saved = { type: 'retitleSettled' as const, id: 'a', attempted: 'The Verge', customTitle: 'The Verge', title: 'The Verge', slug: 'the-verge' };

        expect(readerSubscriptionsReducer(attempted, saved).subscriptions[0]?.slug).toBe('the-verge');
    });

    test("a saved retitle that a newer one overtook still keeps the server's slug, and not its title", () => {
        const newer = readerSubscriptionsReducer(ready([subscription('a', null)]), { type: 'retitled', id: 'a', customTitle: 'C', title: 'C' });
        const saved = { type: 'retitleSettled' as const, id: 'a', attempted: 'B', customTitle: 'B', title: 'B', slug: 'b' };

        expect(readerSubscriptionsReducer(newer, saved).subscriptions[0]).toMatchObject({ title: 'C', slug: 'b' });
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

    test('a retry replaces only the matching subscription', () => {
        const other = subscription('b', 'c1', { health: 'error' });
        const retried = subscription('a', 'c1', { health: 'active', lastFetchedAt: '2026-12-04T09:52:00.000Z' });
        const state = readerSubscriptionsReducer(ready([subscription('a', 'c1', { health: 'error' }), other]), { type: 'retried', subscription: retried });

        expect(state.subscriptions).toEqual([retried, other]);
        expect(state.subscriptions[1]).toBe(other);
    });
});
