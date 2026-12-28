// The follows of this visit: which are its own, and the category each made, whatever order the answers arrive in.

import type { FollowCatalogueResponse } from '@frontpage/shared';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, test } from 'bun:test';
import { createFollowStore, madeFor } from '../../../../src/app/(app)/_lib/follow-store';
import { subscription } from '../../../helpers/reader';

const DAY_MS = 24 * 60 * 60 * 1000;

function answer(id: string, categoryId: string, newCategoryIds: string[] = [], createdAt = new Date()): FollowCatalogueResponse {
    return { subscriptions: [{ ...subscription(id, `f-${id}`, id, categoryId), createdAt: createdAt.toISOString() }], newCategoryIds };
}

describe('this visit’s follows', () => {
    test('every feed filed in a category this visit made takes that category with it', () => {
        const store = createFollowStore(new QueryClient());

        store.getState().actions.followed(answer('nasa', 'science', ['science']));
        store.getState().actions.followed(answer('quanta', 'science'));
        store.getState().actions.followed(answer('verge', 'tech'));

        expect(madeFor(store.getState(), 'nasa')).toEqual(['science']);
        expect(madeFor(store.getState(), 'quanta')).toEqual(['science']);
        expect(madeFor(store.getState(), 'verge')).toEqual([]);
    });

    test('also when the answer that names the category comes second', () => {
        const store = createFollowStore(new QueryClient());

        store.getState().actions.followed(answer('quanta', 'science'));
        store.getState().actions.followed(answer('nasa', 'science', ['science']));

        expect(madeFor(store.getState(), 'quanta')).toEqual(['science']);
    });

    test('a feed that turns out to be followed since last week is not one of them', () => {
        const store = createFollowStore(new QueryClient());

        store.getState().actions.followed(answer('nasa', 'science', [], new Date(Date.now() - 7 * DAY_MS)));
        store.getState().actions.followed(answer('quanta', 'science'));

        expect(Object.keys(store.getState().filedIn)).toEqual(['quanta']);
    });

    test('an answer without its feed adds nothing', () => {
        const store = createFollowStore(new QueryClient());

        store.getState().actions.followed({ subscriptions: [], newCategoryIds: [] });

        expect(store.getState().filedIn).toEqual({});
    });
});
