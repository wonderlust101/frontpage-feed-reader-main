import { describe, expect, test } from 'bun:test';
import { guestCategoryHref, readerCategoryHref, readerFeedHref, signInHref, SUBSCRIPTIONS_PAGE } from '../../src/lib/routes';

describe('route builders', () => {
    test('build the reader and guest pages from an id', () => {
        expect<string>(readerCategoryHref('c1')).toBe('/user/c/c1');
        expect<string>(readerFeedHref('f1')).toBe('/user/f/f1');
        expect<string>(guestCategoryHref('design')).toBe('/guest/c/design');
        expect(SUBSCRIPTIONS_PAGE).toBe('/user/settings/subscriptions');
    });

    test('signInHref carries the return path, encoded', () => {
        expect(signInHref()).toBe('/sign-in');
        expect(signInHref('/user/c/a b?x=1')).toBe('/sign-in?next=%2Fuser%2Fc%2Fa%20b%3Fx%3D1');
    });
});
