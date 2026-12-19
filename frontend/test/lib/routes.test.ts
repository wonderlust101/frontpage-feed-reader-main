import { describe, expect, test } from 'bun:test';
import { isSettingsPath, readerArticleHref, readerListHref, readerCategoryHref, readerFeedHref, signInHref, signedOutHref, subscriptionFeedHref, subscriptionsMoveIntoHref, SUBSCRIPTIONS_PAGE } from '../../src/lib/routes';

describe('isSettingsPath', () => {
    test('Settings\' home and its pages, never a path that only starts with the same letters', () => {
        expect(isSettingsPath('/settings')).toBe(true);
        expect(isSettingsPath('/settings/subscriptions')).toBe(true);
        expect(isSettingsPath('/settingsX')).toBe(false);
        expect(isSettingsPath('/feed')).toBe(false);
        expect(isSettingsPath('/c/settings')).toBe(false);
    });
});

describe('route builders', () => {
    test('build the list and Settings pages from an id', () => {
        expect<string>(readerCategoryHref('c1')).toBe('/c/c1');
        expect<string>(readerFeedHref('f1')).toBe('/f/f1');
        expect<string>(subscriptionFeedHref('s 1')).toBe('/settings/subscriptions?view=feeds&feed=s%201');
        expect(SUBSCRIPTIONS_PAGE).toBe('/settings/subscriptions');
    });

    test('reader list and article pages, for every scope', () => {
        expect<string>(readerListHref({ kind: 'all' })).toBe('/feed');
        expect<string>(readerListHref({ kind: 'category', id: 'uncategorized' })).toBe('/c/uncategorized');
        expect<string>(readerListHref({ kind: 'feed', id: 'f1' })).toBe('/f/f1');
        expect<string>(readerArticleHref({ kind: 'all' }, 'i1')).toBe('/feed/a/i1');
        expect<string>(readerArticleHref({ kind: 'category', id: 'c1' }, 'i1')).toBe('/c/c1/a/i1');
        expect<string>(readerArticleHref({ kind: 'category', id: 'uncategorized' }, 'i1')).toBe('/c/uncategorized/a/i1');
        expect<string>(readerArticleHref({ kind: 'feed', id: 'f1' }, 'i1')).toBe('/f/f1/a/i1');
    });

    test('subscriptionsMoveIntoHref opens the Feeds view ready to move into a category, filtered when asked', () => {
        expect<string>(subscriptionsMoveIntoHref('c 1', { onlyUncategorized: false })).toBe('/settings/subscriptions?view=feeds&into=c%201');
        expect<string>(subscriptionsMoveIntoHref('c1', { onlyUncategorized: true })).toBe('/settings/subscriptions?view=feeds&into=c1&category=uncategorized');
    });

    test('signInHref carries the return path, encoded', () => {
        expect(signInHref()).toBe('/sign-in');
        expect(signInHref('/c/a b?x=1')).toBe('/sign-in?next=%2Fc%2Fa%20b%3Fx%3D1');
    });
});

describe('signedOutHref', () => {
    test('carries the address to come back to, encoded', () => {
        expect<string>(signedOutHref('/c/a b?x=1')).toBe('/signed-out?next=%2Fc%2Fa%20b%3Fx%3D1');
    });
});
