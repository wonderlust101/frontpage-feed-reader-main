// scopeFromPath: the list a reader path belongs to, a list page's own or an open article's, and none off the lists.

import { describe, expect, test } from 'bun:test';
import { scopeFromPath } from '../../../../src/app/user/_lib/page-scope';

describe('scopeFromPath', () => {
    test('All items, and an article read in it', () => {
        expect(scopeFromPath('/user')).toEqual({ kind: 'all' });
        expect(scopeFromPath('/user/a/i-1')).toEqual({ kind: 'all' });
    });

    test('a category page, Uncategorized among them, and an article read in one', () => {
        expect(scopeFromPath('/user/c/design')).toEqual({ kind: 'category', id: 'design' });
        expect(scopeFromPath('/user/c/uncategorized')).toEqual({ kind: 'category', id: 'uncategorized' });
        expect(scopeFromPath('/user/c/design/a/i-1')).toEqual({ kind: 'category', id: 'design' });
    });

    test('a feed page, and an article read in it', () => {
        expect(scopeFromPath('/user/f/f-css')).toEqual({ kind: 'feed', id: 'f-css' });
        expect(scopeFromPath('/user/f/f-css/a/i-1')).toEqual({ kind: 'feed', id: 'f-css' });
    });

    test('Settings and paths outside the reader have no list', () => {
        expect(scopeFromPath('/user/settings')).toBeNull();
        expect(scopeFromPath('/user/settings/subscriptions')).toBeNull();
        expect(scopeFromPath('/guest/c/design')).toBeNull();
        expect(scopeFromPath('/user/c')).toBeNull();
    });
});
