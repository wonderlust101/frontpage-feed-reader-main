// The list's query parameters and mark-all's scope: defaults, scopes, every rejection and which rejection wins. The
// read-state bodies' rules are tested with their schemas in packages/shared/test/requests.test.ts.

import { describe, expect, test } from 'bun:test';
import { encodeCursor } from '../../../src/modules/items/items.cursor';
import { parseItemListQuery, parseItemScopeQuery, parseMarkAllRead } from '../../../src/modules/items/items.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

const NEWEST_CURSOR = encodeCursor({ order: 'newest', sortAt: '2026-03-01T10:00:00.123456Z', id: SAMPLE_UUID });

describe('parseItemListQuery', () => {
    test('no parameters → everything, all items, newest first, 30 per page, first page', () => {
        expect(parseItemListQuery({})).toEqual({ scope: { kind: 'all' }, unreadOnly: false, order: 'newest', limit: 30, cursor: null });
    });

    test('feed=<id> → that feed', () => {
        expect(parseItemListQuery({ feed: SAMPLE_UUID }).scope).toEqual({ kind: 'feed', feedId: SAMPLE_UUID });
    });

    test('category=<id> → that category; category=uncategorized → feeds without one', () => {
        expect(parseItemListQuery({ category: SAMPLE_UUID }).scope).toEqual({ kind: 'category', categoryId: SAMPLE_UUID });
        expect(parseItemListQuery({ category: 'uncategorized' }).scope).toEqual({ kind: 'category', categoryId: null });
    });

    test('reads unread, order, limit and cursor', () => {
        expect(parseItemListQuery({ unread: 'true', order: 'newest', limit: '100', cursor: NEWEST_CURSOR })).toEqual({
            scope: { kind: 'all' },
            unreadOnly: true,
            order: 'newest',
            limit: 100,
            cursor: { order: 'newest', sortAt: '2026-03-01T10:00:00.123456Z', id: SAMPLE_UUID },
        });
        expect(parseItemListQuery({ unread: 'false', order: 'oldest', limit: '1' })).toMatchObject({ unreadOnly: false, order: 'oldest', limit: 1 });
    });

    test('reads since, the time an article must have arrived after', () => {
        expect(parseItemListQuery({ since: '2026-03-01T10:00:00.123Z' }).since).toEqual(new Date('2026-03-01T10:00:00.123Z'));
        expect(parseItemListQuery({}).since).toBeUndefined();
    });

    test('a limit with leading zeros is still a whole number', () => {
        expect(parseItemListQuery({ limit: '030' }).limit).toBe(30);
    });

    test('ignores unknown parameters, including bracketed ones like feed[]', () => {
        expect(parseItemListQuery({ userId: 'someone-else', 'feed[]': SAMPLE_UUID, page: '2' })).toEqual(parseItemListQuery({}));
    });

    test.each([
        ['unread', { unread: 'yes' }],
        ['unread', { unread: 'TRUE' }],
        ['unread', { unread: '' }],
        ['order', { order: 'random' }],
        ['order', { order: '' }],
        ['limit', { limit: '0' }],
        ['limit', { limit: '101' }],
        ['limit', { limit: '-1' }],
        ['limit', { limit: '1.5' }],
        ['limit', { limit: '1e2' }],
        ['limit', { limit: ' 5' }],
        ['limit', { limit: 'abc' }],
        ['limit', { limit: '' }],
        ['cursor', { cursor: 'garbage' }],
        ['cursor', { cursor: '' }],
        ['since', { since: 'yesterday' }],
        ['since', { since: '' }],
        ['since', { since: '2026-02-30T10:00:00.000Z' }],
        ['since', { since: '0000-01-01T00:00:00.000Z' }],
    ])('a bad %s (%p) → 400 bad_request', (_name, query) => {
        expect(httpErrorThrownBy(() => parseItemListQuery(query))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test('a cursor made for the other order → 400 bad_request', () => {
        expect(httpErrorThrownBy(() => parseItemListQuery({ order: 'oldest', cursor: NEWEST_CURSOR }))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test.each(['feed', 'category', 'unread', 'order', 'limit', 'cursor', 'since'])('%s sent twice → 400 bad_request naming it', (name) => {
        const err = httpErrorThrownBy(() => parseItemListQuery({ [name]: ['a', 'b'] }));

        expect(err).toMatchObject({ status: 400, code: 'bad_request' });
        expect(err.message).toStartWith(`${name}: `);
    });

    test('feed and category together → 400 bad_request', () => {
        expect(httpErrorThrownBy(() => parseItemListQuery({ feed: SAMPLE_UUID, category: SAMPLE_UUID }))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test.each(['not-a-uuid', '', `${SAMPLE_UUID}x`])('feed=%p → 404 feed_not_found, like a feed the reader does not follow', (feed) => {
        expect(httpErrorThrownBy(() => parseItemListQuery({ feed }))).toMatchObject({ status: 404, code: 'feed_not_found', message: 'Feed not found' });
    });

    test.each(['not-a-uuid', '', 'Uncategorized', 'UNCATEGORIZED'])(
        'category=%p → 404 category_not_found (only the exact word means Uncategorized)',
        (category) => {
            expect(httpErrorThrownBy(() => parseItemListQuery({ category }))).toMatchObject({ status: 404, code: 'category_not_found', message: 'Category not found' });
        },
    );

    test('a 400 wins over a 404 when a request has both problems', () => {
        expect(httpErrorThrownBy(() => parseItemListQuery({ feed: 'nope', limit: '0' }))).toMatchObject({ status: 400 });
        expect(httpErrorThrownBy(() => parseItemListQuery({ category: 'nope', cursor: 'garbage' }))).toMatchObject({ status: 400 });
    });
});

describe('parseMarkAllRead', () => {
    test('an empty body → everything, no asOf', () => {
        expect(parseMarkAllRead({})).toEqual({ scope: { kind: 'all' }, asOf: null });
    });

    test('feed, category and Uncategorized scopes', () => {
        expect(parseMarkAllRead({ feed: SAMPLE_UUID }).scope).toEqual({ kind: 'feed', feedId: SAMPLE_UUID });
        expect(parseMarkAllRead({ category: SAMPLE_UUID }).scope).toEqual({ kind: 'category', categoryId: SAMPLE_UUID });
        expect(parseMarkAllRead({ category: 'uncategorized' }).scope).toEqual({ kind: 'category', categoryId: null });
    });

    test('asOf in the form the API sends, with milliseconds or microseconds, or in the future', () => {
        expect(parseMarkAllRead({ asOf: '2026-03-01T10:00:00.123Z' }).asOf).toEqual(new Date('2026-03-01T10:00:00.123Z'));
        expect(parseMarkAllRead({ asOf: '2026-03-01T10:00:00.123456Z' }).asOf).toEqual(new Date('2026-03-01T10:00:00.123Z'));
        expect(parseMarkAllRead({ asOf: '2999-01-01T00:00:00Z' }).asOf).toEqual(new Date('2999-01-01T00:00:00Z'));
    });

    test.each([
        ['feed and category together', { feed: SAMPLE_UUID, category: 'uncategorized' }],
        ['a feed that is not a string', { feed: 1 }],
        ['a category that is null', { category: null }],
        ['asOf that is a number', { asOf: 1772359200000 }],
        ['asOf that Date.parse would read as a year', { asOf: '1' }],
        ['asOf without a time zone', { asOf: '2026-03-01T10:00:00' }],
        ['asOf with an offset', { asOf: '2026-03-01T10:00:00+02:00' }],
        ['asOf on a day that does not exist', { asOf: '2026-02-30T10:00:00Z' }],
        ['asOf at hour 24', { asOf: '2026-03-01T24:00:00Z' }],
        ['asOf in year 0000, which Postgres cannot store', { asOf: '0000-03-01T10:00:00Z' }],
        ['asOf with more than microseconds', { asOf: '2026-03-01T10:00:00.1234567Z' }],
        ['a body that is not an object', null],
    ])('%s → 400 bad_request', (_case, body) => {
        expect(httpErrorThrownBy(() => parseMarkAllRead(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test('ids that are not UUIDs → 404, like a feed or category the reader cannot see', () => {
        expect(httpErrorThrownBy(() => parseMarkAllRead({ feed: 'nope' }))).toMatchObject({ status: 404, code: 'feed_not_found' });
        expect(httpErrorThrownBy(() => parseMarkAllRead({ category: 'Uncategorized' }))).toMatchObject({ status: 404, code: 'category_not_found' });
    });

    test('a 400 wins over a 404 when a request has both problems', () => {
        expect(httpErrorThrownBy(() => parseMarkAllRead({ feed: 'nope', asOf: 'yesterday' }))).toMatchObject({ status: 400 });
    });
});

describe('parseItemScopeQuery', () => {
    test('no parameters → everything', () => {
        expect(parseItemScopeQuery({})).toEqual({ kind: 'all' });
    });

    test('category=uncategorized → Uncategorized; feed=<id> → that feed', () => {
        expect(parseItemScopeQuery({ category: 'uncategorized' })).toEqual({ kind: 'category', categoryId: null });
        expect(parseItemScopeQuery({ feed: SAMPLE_UUID })).toEqual({ kind: 'feed', feedId: SAMPLE_UUID });
    });

    test('feed and category together → 400 bad_request', () => {
        expect(httpErrorThrownBy(() => parseItemScopeQuery({ feed: 'x', category: 'y' }))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test('category=not-a-uuid → 404 category_not_found', () => {
        expect(httpErrorThrownBy(() => parseItemScopeQuery({ category: 'not-a-uuid' }))).toMatchObject({ status: 404, code: 'category_not_found' });
    });
});
