// What Discover remembers of a visit: where the reader has been, what they unfolded, and the category being read.

import { describe, expect, test } from 'bun:test';
import { createDiscoverStore } from '../../../src/features/discover/discover-store';

describe('discover store', () => {
    test('a category being read has its sticker pressed on, for good', () => {
        const store = createDiscoverStore();
        const { actions } = store.getState();

        actions.read(['science']);
        actions.read(['design', 'travel']);
        actions.read(['science']);

        expect(store.getState().current).toEqual(['science']);
        expect(store.getState().pressed).toEqual(['science', 'design', 'travel']);
    });

    test('a jump holds its goal until it is let go', () => {
        const store = createDiscoverStore();
        const { actions } = store.getState();

        actions.hold(['sports'], 400);
        expect([store.getState().current, store.getState().heldAt]).toEqual([['sports'], 400]);

        actions.letGo();
        expect([store.getState().current, store.getState().heldAt]).toEqual([['sports'], null]);
    });

    test('says nothing new when nothing changed', () => {
        const store = createDiscoverStore();

        store.getState().actions.read(['science']);

        const before = store.getState();

        store.getState().actions.read(['science']);
        expect(store.getState()).toBe(before);
    });

    test('unfolds and folds one category', () => {
        const store = createDiscoverStore();
        const { actions } = store.getState();

        actions.toggle('science');
        actions.toggle('design');
        actions.toggle('science');

        expect(store.getState().unfolded).toEqual(['design']);
    });
});
