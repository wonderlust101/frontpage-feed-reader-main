// scopeFromPath: the list a reader path belongs to, a list page's own or an open article's, and none off the lists.

import { describe, expect, test } from 'bun:test';
import { scopeFromPath } from '../../../../src/app/(app)/_lib/page-scope';

describe('scopeFromPath', () => {
    test('All items, and an article read in it', () => {
        expect(scopeFromPath('/feed')).toEqual({ kind: 'all' });
        expect(scopeFromPath('/feed/a/i-1')).toEqual({ kind: 'all' });
    });

    test('a category page, Uncategorized among them, and an article read in one', () => {
        expect(scopeFromPath('/c/design')).toEqual({ kind: 'category', id: 'design' });
        expect(scopeFromPath('/c/uncategorized')).toEqual({ kind: 'category', id: 'uncategorized' });
        expect(scopeFromPath('/c/design/a/i-1')).toEqual({ kind: 'category', id: 'design' });
    });

    test('a feed page, and an article read in it', () => {
        expect(scopeFromPath('/f/f-css')).toEqual({ kind: 'feed', id: 'f-css' });
        expect(scopeFromPath('/f/f-css/a/i-1')).toEqual({ kind: 'feed', id: 'f-css' });
    });

    test('Settings and paths outside the reader have no list', () => {
        expect(scopeFromPath('/settings')).toBeNull();
        expect(scopeFromPath('/settings/subscriptions')).toBeNull();
        expect(scopeFromPath('/guest/c/design')).toBeNull();
        expect(scopeFromPath('/c')).toBeNull();
    });
});
