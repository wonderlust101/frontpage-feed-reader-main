// The numbers under a list's title: totals from the counts answer, unread from the sidebar's list.

import type { CategoryListResponse, ItemCountsResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { countsLine, totalFor, unreadFor } from '../../../src/features/items/item-counts';

const COUNTS: ItemCountsResponse = {
    total: { items: 214, unread: 12 },
    categories: [{ categoryId: 'c1', items: 50, unread: 5 }, { categoryId: null, items: 7, unread: 2 }],
    feeds: [{ feedId: 'f1', categoryId: 'c1', items: 20, unread: 1 }],
};

const LIST: CategoryListResponse = {
    categories: [{ id: 'c1', slug: 'c1', name: 'Design', color: 'lemon', position: 0, pinPosition: null, layout: null, unread: 5 }],
    uncategorized: { unread: 2 },
    feeds: [{ feedId: 'f1', unread: 1 }],
    unreadTotal: 12,
    itemTotal: 214,
};

describe('totalFor', () => {
    test('reads each scope, with Uncategorized from the null category', () => {
        expect(totalFor({ kind: 'all' }, COUNTS)).toBe(214);
        expect(totalFor({ kind: 'category', id: 'c1', slug: 'c1' }, COUNTS)).toBe(50);
        expect(totalFor({ kind: 'category', id: 'uncategorized', slug: 'uncategorized' }, COUNTS)).toBe(7);
        expect(totalFor({ kind: 'feed', id: 'f1', slug: 'f1' }, COUNTS)).toBe(20);
    });

    test('is null for a scope the answer lacks', () => {
        expect(totalFor({ kind: 'feed', id: 'nope', slug: 'nope' }, COUNTS)).toBeNull();
    });
});

describe('unreadFor', () => {
    test('reads each scope, and is 0 when not found', () => {
        expect(unreadFor({ kind: 'all' }, LIST)).toBe(12);
        expect(unreadFor({ kind: 'category', id: 'c1', slug: 'c1' }, LIST)).toBe(5);
        expect(unreadFor({ kind: 'category', id: 'uncategorized', slug: 'uncategorized' }, LIST)).toBe(2);
        expect(unreadFor({ kind: 'feed', id: 'f1', slug: 'f1' }, LIST)).toBe(1);
        expect(unreadFor({ kind: 'feed', id: 'nope', slug: 'nope' }, LIST)).toBe(0);
    });
});

describe('countsLine', () => {
    test('words each case', () => {
        expect(countsLine(12, 214)).toBe('12 unread · 214 articles');
        expect(countsLine(0, 214)).toBe('All caught up · 214 articles');
        expect(countsLine(0, 1)).toBe('All caught up · 1 article');
        expect(countsLine(1, 1)).toBe('1 unread');
        expect(countsLine(30, 30)).toBe('30 unread');
        expect(countsLine(0, 0)).toBe('No Articles Yet');
        expect(countsLine(5, null)).toBeNull();
    });

    test('filtered to unread, it says how many of the whole those are, read ones included in the whole', () => {
        expect(countsLine(9, 91, { filtered: true })).toBe('9 unread of 91 articles');
        expect(countsLine(0, 91, { filtered: true })).toBe('All caught up · 91 articles');
        expect(countsLine(1, 1, { filtered: true })).toBe('1 unread of 1 article');
        expect(countsLine(0, 0, { filtered: true })).toBe('No Articles Yet');
    });
});
