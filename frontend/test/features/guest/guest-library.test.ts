// The guest's library in the reader's shapes: every catalogue category in order with the device's unread counts, every
// feed a healthy subscription (no Settings chip, no Add feed state), and the layouts from the cookie.

import { HINTS, type GuestFeedSummary, type ItemCountsResponse } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { describe, expect, test } from 'bun:test';
import { emptyKind } from '../../../src/app/(app)/_lib/empty-kind';
import { needsAttention } from '../../../src/app/(app)/_lib/feed-status';
import { parseGuestLayouts } from '../../../src/features/guest/guest-layouts';
import { guestCategories, guestLists, guestPreferences, guestSubscriptions, withGuestLayouts } from '../../../src/features/guest/guest-library';

// One feed per catalogue category, as the seeded API answers.
const FEEDS: GuestFeedSummary[] = CATALOGUE.map((category, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    title: category.feeds[0]!.title,
    slug: `feed-${index}`,
    categoryId: category.id,
    siteUrl: category.feeds[0]!.siteUrl,
    iconUrl: null,
    description: '',
    isFailing: false,
}));

const NO_LAYOUTS = parseGuestLayouts(undefined);

describe('guestLists', () => {
    test('takes each page\'s layout from the cookie, the rest following their parent', () => {
        const lists = guestLists({ feeds: FEEDS }, parseGuestLayouts(`all:c,c/${CATALOGUE[0]!.id}:m,f/${FEEDS[1]!.id}:l`));

        expect(lists.preferences.preferences).toEqual({ layout: 'cards', uncategorizedLayout: null, isLayoutPicked: true, seen: [...HINTS] });
        expect(lists.categories?.categories.map((category) => category.layout).slice(0, 2)).toEqual(['media', null]);
        expect(lists.subscriptions?.subscriptions.map((feed) => feed.layout).slice(0, 3)).toEqual([null, 'list', null]);
    });

    test('no feeds (or none read) leaves the lists out, and only the layouts stand', () => {
        const preferences = guestPreferences(NO_LAYOUTS);

        expect(preferences.preferences).toEqual({ layout: 'list', uncategorizedLayout: null, isLayoutPicked: true, seen: [...HINTS] });

        expect(guestLists({ feeds: [] }, NO_LAYOUTS)).toEqual({ feeds: null, categories: null, subscriptions: null, preferences });
        expect(guestLists(null, NO_LAYOUTS).categories).toBeNull();
    });
});

describe('guestSubscriptions', () => {
    test('every feed is healthy, so nothing offers Settings', () => {
        const { subscriptions } = guestSubscriptions(FEEDS, NO_LAYOUTS);

        expect(subscriptions.every((feed) => feed.health === 'active' && feed.lastError === null && !needsAttention(feed))).toBeTrue();
    });

    test('no list ever shows a reader\'s "add a feed" states', () => {
        const { subscriptions } = guestSubscriptions(FEEDS, NO_LAYOUTS);
        const scopes = [{ kind: 'all' as const }, ...CATALOGUE.map((category) => ({ kind: 'category' as const, id: category.id, slug: category.id }))];
        const kinds = scopes.map((scope) => emptyKind(scope, subscriptions, false));

        expect(kinds.every((kind) => kind === 'waiting')).toBeTrue();
        expect(() => guestSubscriptions([], NO_LAYOUTS)).toThrow();
    });
});

describe('guestCategories', () => {
    test('the catalogue\'s categories in order, with unread from the counts', () => {
        const [first, second] = FEEDS;
        const counts: ItemCountsResponse = {
            total: { items: 9, unread: 5 },
            categories: [{ categoryId: first!.categoryId, items: 4, unread: 3 }, { categoryId: second!.categoryId, items: 5, unread: 2 }],
            feeds: [
                { feedId: first!.id, categoryId: first!.categoryId, items: 4, unread: 3 },
                { feedId: second!.id, categoryId: second!.categoryId, items: 5, unread: 2 },
            ],
        };
        const list = guestCategories(FEEDS, NO_LAYOUTS, counts);

        expect(list.categories.map((category) => category.id)).toEqual(CATALOGUE.map((category) => category.id));
        expect(list.categories.slice(0, 3).map((category) => category.unread)).toEqual([3, 2, 0]);
        expect(list.feeds.slice(0, 2)).toEqual([{ feedId: first!.id, unread: 3 }, { feedId: second!.id, unread: 2 }]);
        expect([list.unreadTotal, list.itemTotal, list.uncategorized]).toEqual([5, 9, null]);
    });

    test('without counts, nothing is unread', () => {
        const list = guestCategories(FEEDS, NO_LAYOUTS, null);

        expect(list.unreadTotal + list.categories.reduce((sum, category) => sum + category.unread, 0)).toBe(0);
    });
});

describe('withGuestLayouts', () => {
    test('changes only the layouts', () => {
        const lists = guestLists({ feeds: FEEDS }, NO_LAYOUTS);
        const relaid = withGuestLayouts({ categories: lists.categories!, subscriptions: lists.subscriptions! }, parseGuestLayouts(`f/${FEEDS[0]!.id}:c`));

        expect(relaid.subscriptions?.subscriptions[0]?.layout).toBe('cards');
        expect(relaid.categories?.categories).toEqual(lists.categories!.categories);
    });
});
