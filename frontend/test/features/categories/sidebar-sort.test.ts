// The sidebar's sort: Your order is left alone, the unread sorts break ties A–Z either way, A–Z reads numbers as
// numbers, and a cookie it doesn't know falls back to Your order.

import { describe, expect, test } from 'bun:test';
import { parseSidebarSort, sidebarSortCookie, sortedFeeds, sortedRows } from '../../../src/features/categories/sidebar-sort';

const ROWS = [
    { name: 'World news', unread: 3 },
    { name: 'design', unread: 9 },
    { name: 'Feed 10', unread: 3 },
    { name: 'Feed 2', unread: 0 },
];

const names = (rows: { name: string }[]) => rows.map((row) => row.name);

describe('sortedRows', () => {
    test('Your order keeps the order given', () => {
        expect(sortedRows(ROWS, 'yours')).toBe(ROWS);
    });

    test('Most unread puts the most first, then A–Z among equals', () => {
        expect(names(sortedRows(ROWS, 'unread'))).toEqual(['design', 'Feed 10', 'World news', 'Feed 2']);
    });

    test('Fewest unread puts the fewest first, still A–Z among equals', () => {
        expect(names(sortedRows(ROWS, 'fewest'))).toEqual(['Feed 2', 'Feed 10', 'World news', 'design']);
    });

    test('A–Z ignores case and reads numbers as numbers; Z–A is its reverse', () => {
        expect(names(sortedRows(ROWS, 'name'))).toEqual(['design', 'Feed 2', 'Feed 10', 'World news']);
        expect(names(sortedRows(ROWS, 'name-desc'))).toEqual(['World news', 'Feed 10', 'Feed 2', 'design']);
    });
});

describe('sortedFeeds', () => {
    test('feeds have no order of their own, so Your order reads A–Z', () => {
        expect(names(sortedFeeds(ROWS, 'yours'))).toEqual(['design', 'Feed 2', 'Feed 10', 'World news']);
        expect(names(sortedFeeds(ROWS, 'unread'))[0]).toBe('design');
        expect(names(sortedFeeds(ROWS, 'name-desc'))[0]).toBe('World news');
    });
});

describe('the cookie', () => {
    test('a known value is kept; a missing or unknown one is Your order', () => {
        expect(parseSidebarSort('unread')).toBe('unread');
        expect(parseSidebarSort('name-desc')).toBe('name-desc');
        expect(parseSidebarSort(undefined)).toBe('yours');
        expect(parseSidebarSort('<script>')).toBe('yours');
    });

    test('is written for the whole site, for a year, sent on same-site requests', () => {
        expect(sidebarSortCookie('name')).toBe('frontpage-sidebar-sort=name; path=/; max-age=31536000; samesite=lax');
    });
});
