import { describe, expect, test } from 'bun:test';
import { guestCategoryHref, isSettingsPath, readerArticleHref, readerListHref, readerCategoryHref, readerFeedHref, signInHref, subscriptionFeedHref, subscriptionsMoveIntoHref, SUBSCRIPTIONS_PAGE } from '../../src/lib/routes';

describe('isSettingsPath', () => {
    test('Settings\' home and its pages, never a path that only starts with the same letters', () => {
        expect(isSettingsPath('/user/settings')).toBe(true);
        expect(isSettingsPath('/user/settings/subscriptions')).toBe(true);
        expect(isSettingsPath('/user/settingsX')).toBe(false);
        expect(isSettingsPath('/user')).toBe(false);
        expect(isSettingsPath('/user/c/settings')).toBe(false);
    });
});

describe('route builders', () => {
    test('build the reader and guest pages from an id', () => {
        expect<string>(readerCategoryHref('c1')).toBe('/user/c/c1');
        expect<string>(readerFeedHref('f1')).toBe('/user/f/f1');
        expect<string>(guestCategoryHref('design')).toBe('/guest/c/design');
        expect<string>(subscriptionFeedHref('s 1')).toBe('/user/settings/subscriptions?view=feeds&feed=s%201');
        expect(SUBSCRIPTIONS_PAGE).toBe('/user/settings/subscriptions');
    });

    test('reader list and article pages, for every scope', () => {
        expect<string>(readerListHref({ kind: 'all' })).toBe('/user');
        expect<string>(readerListHref({ kind: 'category', id: 'uncategorized' })).toBe('/user/c/uncategorized');
        expect<string>(readerListHref({ kind: 'feed', id: 'f1' })).toBe('/user/f/f1');
        expect<string>(readerArticleHref({ kind: 'all' }, 'i1')).toBe('/user/a/i1');
        expect<string>(readerArticleHref({ kind: 'category', id: 'c1' }, 'i1')).toBe('/user/c/c1/a/i1');
        expect<string>(readerArticleHref({ kind: 'category', id: 'uncategorized' }, 'i1')).toBe('/user/c/uncategorized/a/i1');
        expect<string>(readerArticleHref({ kind: 'feed', id: 'f1' }, 'i1')).toBe('/user/f/f1/a/i1');
    });

    test('subscriptionsMoveIntoHref opens the Feeds view ready to move into a category, filtered when asked', () => {
        expect<string>(subscriptionsMoveIntoHref('c 1', { onlyUncategorized: false })).toBe('/user/settings/subscriptions?view=feeds&into=c%201');
        expect<string>(subscriptionsMoveIntoHref('c1', { onlyUncategorized: true })).toBe('/user/settings/subscriptions?view=feeds&into=c1&category=uncategorized');
    });

    test('signInHref carries the return path, encoded', () => {
        expect(signInHref()).toBe('/sign-in');
        expect(signInHref('/user/c/a b?x=1')).toBe('/sign-in?next=%2Fuser%2Fc%2Fa%20b%3Fx%3D1');
    });
});
