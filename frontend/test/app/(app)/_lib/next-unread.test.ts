// nextUnread: the first other category with something unread, Uncategorized last; none from All Items.

import { UNCATEGORIZED, type CategoryListResponse } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { nextUnread } from '../../../../src/app/(app)/_lib/next-unread';
import type { ItemScope } from '../../../../src/features/items/items-query';

const category = (id: string, unread: number) => ({ id, slug: id, name: id.toUpperCase(), unread });
const list = (unread: Record<string, number>, uncategorized = 0) =>
    ({
        categories: Object.entries(unread).map(([id, count]) => category(id, count)),
        uncategorized: { unread: uncategorized },
    }) as unknown as CategoryListResponse;
const inCategory = (id: string): ItemScope => ({ kind: 'category', id, slug: id });

describe('nextUnread', () => {
    test('skips the list just read and the ones with nothing unread', () => {
        expect(nextUnread(inCategory('a'), list({ a: 3, b: 0, c: 6, d: 1 }))).toEqual<unknown>({ name: 'C', href: '/category/c', unread: '6' });
    });

    test('from a feed, its own category may be next, and a long count is cut as in the sidebar', () => {
        expect(nextUnread({ kind: 'feed', id: 'f', slug: 'f' }, list({ a: 250 }))).toEqual<unknown>({ name: 'A', href: '/category/a', unread: '99+' });
    });

    test('Uncategorized comes last, never after itself', () => {
        expect(nextUnread(inCategory('a'), list({ a: 0, b: 1 }, 2))?.href).toBe<unknown>('/category/b');
        expect(nextUnread(inCategory('a'), list({ a: 0 }, 2))?.href).toBe<unknown>('/category/uncategorized');
        expect(nextUnread(inCategory(UNCATEGORIZED), list({ a: 0 }, 2))).toBeUndefined();
    });

    test('All Items leads nowhere', () => {
        expect(nextUnread({ kind: 'all' }, list({ a: 5 }))).toBeUndefined();
    });
});
