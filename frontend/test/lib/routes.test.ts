import { describe, expect, test } from 'bun:test';
import { guestCategoryHref, readerCategoryHref, readerFeedHref, signInHref, subscriptionFeedHref, subscriptionsMoveIntoHref, SUBSCRIPTIONS_PAGE } from '../../src/lib/routes';

describe('route builders', () => {
    test('build the reader and guest pages from an id', () => {
        expect<string>(readerCategoryHref('c1')).toBe('/user/c/c1');
        expect<string>(readerFeedHref('f1')).toBe('/user/f/f1');
        expect<string>(guestCategoryHref('design')).toBe('/guest/c/design');
        expect<string>(subscriptionFeedHref('s 1')).toBe('/user/settings/subscriptions?view=feeds&feed=s%201');
        expect(SUBSCRIPTIONS_PAGE).toBe('/user/settings/subscriptions');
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
