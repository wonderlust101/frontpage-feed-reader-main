// Discover's library source: every way on leads to Discover, the articles are the guest API's, and nothing says what was
// read there, not even this device's marks from before signing in.

import type { ItemListResponse, ItemResponse } from '@frontpage/shared';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { DISCOVER_SOURCE } from '../../../../src/app/(app)/_lib/discover-source';
import { firstVisitState, markItems, READ_MARKS_KEY } from '../../../../src/features/guest/read-marks';
import { stubApi, type ApiStub } from '../../../helpers/api';

const NASA = { kind: 'feed', id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', slug: 'nasa' } as const;
const OLD = { id: 'i1', shortId: 'x7Kp2mQa', firstSeenAt: '2020-01-01T00:00:00.000Z', isRead: false, feed: { id: NASA.id, categoryId: 'science' } };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    localStorage.clear();
});

describe('DISCOVER_SOURCE', () => {
    test('leads to Discover: the page, a feed and a category on it, and articles under their feed', () => {
        const { places } = DISCOVER_SOURCE;

        expect<string>(places.list(NASA)).toBe('/discover');
        expect<string>(places.list({ kind: 'all' })).toBe('/discover');
        expect<string>(places.feed('nasa')).toBe('/discover?feed=nasa');
        expect<string>(places.category('science')).toBe('/discover#science');
        expect<string>(places.article(NASA, 'x7Kp2mQa')).toBe('/discover/nasa/x7Kp2mQa');
        expect(places.back).toBe('Discover');
    });

    test('says of no article that it was read, whatever this device marked as a guest', async () => {
        localStorage.setItem(READ_MARKS_KEY, JSON.stringify(markItems(firstVisitState(new Date()), [OLD], true)));
        api.answer('GET', '/api/guest/items/x7Kp2mQa', { body: { item: OLD, newer: null, older: null } });
        api.answer('GET', '/api/guest/items', { body: { items: [OLD], nextCursor: null, asOf: OLD.firstSeenAt, hasPictures: null } });

        const client = new QueryClient();
        const article = await client.fetchQuery(DISCOVER_SOURCE.item(NASA, 'x7Kp2mQa') as never) as ItemResponse;
        const list = await client.fetchInfiniteQuery(DISCOVER_SOURCE.items(NASA, null) as never) as { pages: ItemListResponse[] };

        expect(article.item.isRead).toBeFalse();
        expect(list.pages[0]?.items[0]?.isRead).toBeFalse();
    });

    test('is a reader\'s page: no guest\'s offers', () => {
        expect(DISCOVER_SOURCE.isGuest).toBeFalse();
        expect(DISCOVER_SOURCE.categoryColor({ id: 'science', color: 'aqua' })).toBe('var(--color-field-aqua)');
    });
});
