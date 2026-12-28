import { describe, expect, test } from 'bun:test';
import { discoverArticleHref, isDiscoverPath, isSettingsPath, isSignedInOnlyPath, readerArticleHref, readerListHref, readerCategoryHref, readerFeedHref, signInHref, signedOutHref, subscriptionFeedHref, subscriptionsMoveIntoHref, SUBSCRIPTIONS_PAGE } from '../../src/lib/routes';

describe('isSettingsPath', () => {
    test('Settings\' home and its pages, never a path that only starts with the same letters', () => {
        expect(isSettingsPath('/settings')).toBe(true);
        expect(isSettingsPath('/settings/subscriptions')).toBe(true);
        expect(isSettingsPath('/settingsX')).toBe(false);
        expect(isSettingsPath('/all')).toBe(false);
        expect(isSettingsPath('/category/settings')).toBe(false);
    });
});

describe('isDiscoverPath', () => {
    test('Discover and the articles read under it, never a path that only starts with the same letters', () => {
        expect(isDiscoverPath('/discover')).toBe(true);
        expect(isDiscoverPath('/discover/the-verge/x7Kp2mQa')).toBe(true);
        expect(isDiscoverPath('/discovery')).toBe(false);
        expect(isDiscoverPath('/feed/discover')).toBe(false);
    });
});

describe('isSignedInOnlyPath', () => {
    test('Settings, Discover and the welcome, with a query or a hash too; the shared pages are not', () => {
        expect(isSignedInOnlyPath('/settings/reading?x=1')).toBe(true);
        expect(isSignedInOnlyPath('/discover#science')).toBe(true);
        expect(isSignedInOnlyPath('/discover/the-verge/x7Kp2mQa')).toBe(true);
        expect(isSignedInOnlyPath('/welcome?page=feeds')).toBe(true);
        expect(isSignedInOnlyPath('/welcomes')).toBe(false);
        expect(isSignedInOnlyPath('/all')).toBe(false);
    });
});

describe('route builders', () => {
    test('an article on Discover, after its feed', () => {
        expect<string>(discoverArticleHref('the-verge', 'x7Kp2mQa')).toBe('/discover/the-verge/x7Kp2mQa');
    });

    test('build the list pages from a slug and Settings from an id', () => {
        expect<string>(readerCategoryHref('tech-news')).toBe('/category/tech-news');
        expect<string>(readerFeedHref('the-verge')).toBe('/feed/the-verge');
        expect<string>(subscriptionFeedHref('s 1')).toBe('/settings/subscriptions?view=feeds&feed=s%201');
        expect(SUBSCRIPTIONS_PAGE).toBe('/settings/subscriptions');
    });

    test('reader list and article pages, for every scope', () => {
        const techNews = { kind: 'category', id: 'c1', slug: 'tech-news' } as const;
        const uncategorized = { kind: 'category', id: 'uncategorized', slug: 'uncategorized' } as const;
        const theVerge = { kind: 'feed', id: 'f1', slug: 'the-verge' } as const;

        expect<string>(readerListHref({ kind: 'all' })).toBe('/all');
        expect<string>(readerListHref(uncategorized)).toBe('/category/uncategorized');
        expect<string>(readerListHref(theVerge)).toBe('/feed/the-verge');
        expect<string>(readerArticleHref({ kind: 'all' }, 'x7Kp2mQa')).toBe('/all/x7Kp2mQa');
        expect<string>(readerArticleHref(techNews, 'x7Kp2mQa')).toBe('/category/tech-news/x7Kp2mQa');
        expect<string>(readerArticleHref(uncategorized, 'x7Kp2mQa')).toBe('/category/uncategorized/x7Kp2mQa');
        expect<string>(readerArticleHref(theVerge, 'x7Kp2mQa')).toBe('/feed/the-verge/x7Kp2mQa');
    });

    test('subscriptionsMoveIntoHref opens the Feeds view ready to move into a category, filtered when asked', () => {
        expect<string>(subscriptionsMoveIntoHref('c 1', { onlyUncategorized: false })).toBe('/settings/subscriptions?view=feeds&into=c%201');
        expect<string>(subscriptionsMoveIntoHref('c1', { onlyUncategorized: true })).toBe('/settings/subscriptions?view=feeds&into=c1&category=uncategorized');
    });

    test('signInHref carries the return path, encoded', () => {
        expect(signInHref()).toBe('/sign-in');
        expect(signInHref('/category/a b?x=1')).toBe('/sign-in?next=%2Fcategory%2Fa%20b%3Fx%3D1');
    });
});

describe('signedOutHref', () => {
    test('carries the address to come back to, encoded', () => {
        expect<string>(signedOutHref('/category/a b?x=1')).toBe('/signed-out?next=%2Fcategory%2Fa%20b%3Fx%3D1');
    });
});
