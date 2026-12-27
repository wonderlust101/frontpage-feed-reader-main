// A read change from another tab is checked before it touches the cache.

import { describe, expect, test } from 'bun:test';
import { isReadChange } from '../../../src/features/items/read-sync';

const FEED = { feedId: 'f1', categoryId: null, items: 3, unread: 1 };

describe('isReadChange', () => {
    test('takes the three kinds the app sends', () => {
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [FEED] })).toBe(true);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'category', id: 'c1' }, feeds: [] })).toBe(true);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'all' }, feeds: [FEED] })).toBe(true);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'all' }, feeds: [], asOf: '2026-12-27T14:00:00.000Z' })).toBe(true);
        expect(isReadChange({ kind: 'reload' })).toBe(true);
    });

    test('refuses anything else', () => {
        expect(isReadChange(null)).toBe(false);
        expect(isReadChange('marked')).toBe(false);
        expect(isReadChange({ kind: 'deleted' })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: [1], isRead: true, feeds: [] })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: 'yes', feeds: [] })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: true })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [{ feedId: 'f1' }] })).toBe(false);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'feed' }, feeds: [] })).toBe(false);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'all' }, feeds: [], asOf: 5 })).toBe(false);
    });
});
