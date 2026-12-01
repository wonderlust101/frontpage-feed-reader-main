// Request validation for the subscriptions routes: ids, the subscribe and update bodies, the batch lists and the undo,
// including every rejection.

import { describe, expect, test } from 'bun:test';
import { MAX_CUSTOM_TITLE_LENGTH, MAX_SUBSCRIPTION_BATCH, MAX_UNDO_ENTRIES, type RemovedSubscription } from '@frontpage/shared';
import {
    parseMoveSubscriptionsRequest,
    parseRemoveSubscriptionsRequest,
    parseSubscribeRequest,
    parseSubscriptionId,
    parseSubscriptionUndo,
    parseUpdateSubscriptionRequest,
} from '../../../src/modules/subscriptions/subscriptions.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

const REMOVED: RemovedSubscription = {
    id: SAMPLE_UUID,
    feedId: '9b2d6c1e-4f3a-4e8b-a1c2-d3e4f5a6b7c8',
    customTitle: 'Mine',
    categoryId: null,
    readCutoff: '2026-03-01T10:00:00.123456Z',
    createdAt: '2026-02-01T09:00:00.000000Z',
    pinPosition: null,
};

// `count` distinct UUIDs.
function uuids(count: number): string[] {
    return Array.from({ length: count }, () => crypto.randomUUID());
}

// `count` removed subscriptions, each with its own id and feed.
function removedSubscriptions(count: number): RemovedSubscription[] {
    return uuids(count).map((id) => ({ ...REMOVED, id, feedId: crypto.randomUUID() }));
}

describe('parseSubscriptionId', () => {
    test('accepts a UUID in any case', () => {
        expect(parseSubscriptionId(SAMPLE_UUID)).toBe(SAMPLE_UUID);
        expect(parseSubscriptionId(SAMPLE_UUID.toUpperCase())).toBe(SAMPLE_UUID.toUpperCase());
    });

    test.each(['not-a-uuid', '', `${SAMPLE_UUID}x`, '123'])('%p → 404 not_found, like an id that is not yours', (value) => {
        expect(httpErrorThrownBy(() => parseSubscriptionId(value))).toMatchObject({ status: 404, code: 'not_found', message: 'Subscription not found' });
    });
});

describe('parseSubscribeRequest', () => {
    test('keeps the url and drops unknown fields', () => {
        expect(parseSubscribeRequest({ url: 'css-tricks.com/feed', userId: 'someone-else', extra: 1 })).toEqual({ url: 'css-tricks.com/feed' });
    });

    test('keeps a category id or null', () => {
        expect(parseSubscribeRequest({ url: 'a.test', categoryId: SAMPLE_UUID })).toEqual({ url: 'a.test', categoryId: SAMPLE_UUID });
        expect(parseSubscribeRequest({ url: 'a.test', categoryId: null })).toEqual({ url: 'a.test', categoryId: null });
    });

    test('a missing or non-string url becomes "", which the service rejects as invalid_url', () => {
        expect(parseSubscribeRequest({})).toEqual({ url: '' });
        expect(parseSubscribeRequest({ url: 42 })).toEqual({ url: '' });
    });

    test.each([undefined, null, 'https://a.test', [['https://a.test']], 42])('body %p → 400 bad_request', (body) => {
        expect(httpErrorThrownBy(() => parseSubscribeRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test.each([5, 'design', '', {}])('categoryId %p → 400 bad_request', (categoryId) => {
        expect(httpErrorThrownBy(() => parseSubscribeRequest({ url: 'a.test', categoryId }))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parseUpdateSubscriptionRequest', () => {
    test('trims the custom title', () => {
        expect(parseUpdateSubscriptionRequest({ customTitle: '  My CSS  ' })).toEqual({ customTitle: 'My CSS' });
    });

    test('an empty or blank title clears it (null), and so does null', () => {
        expect(parseUpdateSubscriptionRequest({ customTitle: '' })).toEqual({ customTitle: null });
        expect(parseUpdateSubscriptionRequest({ customTitle: '   ' })).toEqual({ customTitle: null });
        expect(parseUpdateSubscriptionRequest({ customTitle: null })).toEqual({ customTitle: null });
    });

    test('accepts a title of exactly the maximum length, measured after trimming', () => {
        const title = 'x'.repeat(MAX_CUSTOM_TITLE_LENGTH);

        expect(parseUpdateSubscriptionRequest({ customTitle: ` ${title} ` })).toEqual({ customTitle: title });
    });

    test('a title one character too long → 400 bad_request', () => {
        const err = httpErrorThrownBy(() => parseUpdateSubscriptionRequest({ customTitle: 'x'.repeat(MAX_CUSTOM_TITLE_LENGTH + 1) }));

        expect(err).toMatchObject({ status: 400, code: 'bad_request', message: 'customTitle must be at most 200 characters' });
    });

    test('moves to a category, or to Uncategorized with null', () => {
        expect(parseUpdateSubscriptionRequest({ categoryId: SAMPLE_UUID })).toEqual({ categoryId: SAMPLE_UUID });
        expect(parseUpdateSubscriptionRequest({ categoryId: null })).toEqual({ categoryId: null });
    });

    test('changes both fields at once and drops unknown ones', () => {
        expect(parseUpdateSubscriptionRequest({ customTitle: 'A', categoryId: null, feedId: SAMPLE_UUID })).toEqual({ customTitle: 'A', categoryId: null });
    });

    test.each([{}, { feedId: SAMPLE_UUID }])('a body with neither field (%p) → 400 bad_request', (body) => {
        expect(httpErrorThrownBy(() => parseUpdateSubscriptionRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test.each([{ customTitle: 5 }, { customTitle: ['A'] }, { categoryId: 5 }, { categoryId: 'abc' }])('%p → 400 bad_request', (body) => {
        expect(httpErrorThrownBy(() => parseUpdateSubscriptionRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test.each([undefined, null, 'title', [[]]])('body %p → 400 bad_request', (body) => {
        expect(httpErrorThrownBy(() => parseUpdateSubscriptionRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parseMoveSubscriptionsRequest', () => {
    test('lowercases the ids and the category id', () => {
        expect(parseMoveSubscriptionsRequest({ ids: [SAMPLE_UUID.toUpperCase()], categoryId: REMOVED.feedId.toUpperCase() })).toEqual({
            ids: [SAMPLE_UUID],
            categoryId: REMOVED.feedId,
        });
    });

    test('null moves them to Uncategorized', () => {
        expect(parseMoveSubscriptionsRequest({ ids: [SAMPLE_UUID], categoryId: null })).toEqual({ ids: [SAMPLE_UUID], categoryId: null });
    });

    test('accepts MAX_SUBSCRIPTION_BATCH ids', () => {
        expect(parseMoveSubscriptionsRequest({ ids: uuids(MAX_SUBSCRIPTION_BATCH), categoryId: null }).ids).toHaveLength(MAX_SUBSCRIPTION_BATCH);
    });

    test.each([
        ['no categoryId (null must be said out loud)', { ids: [SAMPLE_UUID] }],
        ['a categoryId that is not a UUID', { ids: [SAMPLE_UUID], categoryId: 'design' }],
        ['an empty list', { ids: [], categoryId: null }],
        ['one id too many', { ids: uuids(MAX_SUBSCRIPTION_BATCH + 1), categoryId: null }],
        ['the same id twice, in different case', { ids: [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()], categoryId: null }],
    ])('%s → 400 bad_request', (_case, body) => {
        expect(httpErrorThrownBy(() => parseMoveSubscriptionsRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parseRemoveSubscriptionsRequest', () => {
    test('lowercases the ids', () => {
        expect(parseRemoveSubscriptionsRequest({ ids: [SAMPLE_UUID.toUpperCase()] })).toEqual({ ids: [SAMPLE_UUID] });
    });

    test.each([
        ['not a list', { ids: SAMPLE_UUID }],
        ['an empty list', { ids: [] }],
        ['one id too many', { ids: uuids(MAX_SUBSCRIPTION_BATCH + 1) }],
        ['a value that is not a UUID', { ids: ['feed'] }],
    ])('%s → 400 bad_request', (_case, body) => {
        expect(httpErrorThrownBy(() => parseRemoveSubscriptionsRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parseSubscriptionUndo', () => {
    test('an undo from before pins existed (no pinPosition) restores the feed unpinned; a pinned one keeps its place', () => {
        const old = { ...REMOVED, pinPosition: undefined };

        expect(parseSubscriptionUndo({ subscriptions: [old], marks: [] }).subscriptions[0]?.pinPosition).toBeNull();
        expect(parseSubscriptionUndo({ subscriptions: [{ ...REMOVED, pinPosition: 4 }], marks: [] }).subscriptions[0]?.pinPosition).toBe(4);
    });

    test('passes a well-formed undo through, lowercasing ids and keeping microseconds', () => {
        const categoryId = crypto.randomUUID();
        const itemId = crypto.randomUUID();
        const shouting = { ...REMOVED, id: SAMPLE_UUID.toUpperCase(), categoryId: categoryId.toUpperCase() };
        const sent = { subscriptions: [shouting], marks: [{ itemId, isRead: false }] };

        expect(parseSubscriptionUndo(sent)).toEqual({ subscriptions: [{ ...REMOVED, categoryId }], marks: [{ itemId, isRead: false }] });
    });

    test('accepts the largest undo a remove can answer with', () => {
        const undo = parseSubscriptionUndo({
            subscriptions: removedSubscriptions(MAX_UNDO_ENTRIES),
            marks: uuids(MAX_UNDO_ENTRIES).map((itemId) => ({ itemId, isRead: true })),
        });

        expect(undo.subscriptions).toHaveLength(MAX_UNDO_ENTRIES);
        expect(undo.marks).toHaveLength(MAX_UNDO_ENTRIES);
    });

    test.each([
        ['no subscriptions', { marks: [] }],
        ['an empty list', { subscriptions: [], marks: [] }],
        ['more than MAX_UNDO_ENTRIES subscriptions', { subscriptions: removedSubscriptions(MAX_UNDO_ENTRIES + 1), marks: [] }],
        ['more than MAX_UNDO_ENTRIES marks', { subscriptions: [REMOVED], marks: uuids(MAX_UNDO_ENTRIES + 1).map((itemId) => ({ itemId, isRead: true })) }],
        ['no marks list', { subscriptions: [REMOVED] }],
        ['the same subscription twice', { subscriptions: [REMOVED, { ...REMOVED, feedId: crypto.randomUUID() }], marks: [] }],
        ['the same feed twice', { subscriptions: [REMOVED, { ...REMOVED, id: crypto.randomUUID() }], marks: [] }],
        ['the same item twice', { subscriptions: [REMOVED], marks: [{ itemId: SAMPLE_UUID, isRead: true }, { itemId: SAMPLE_UUID, isRead: false }] }],
        ['an entry that is not an object', { subscriptions: ['feed'], marks: [] }],
        ['an id that is not a UUID', { subscriptions: [{ ...REMOVED, id: 'mine' }], marks: [] }],
        ['a feedId that is not a UUID', { subscriptions: [{ ...REMOVED, feedId: 'feed' }], marks: [] }],
        ['a title over the maximum', { subscriptions: [{ ...REMOVED, customTitle: 'x'.repeat(MAX_CUSTOM_TITLE_LENGTH + 1) }], marks: [] }],
        ['no customTitle', { subscriptions: [{ ...REMOVED, customTitle: undefined }], marks: [] }],
        ['a categoryId that is not a UUID', { subscriptions: [{ ...REMOVED, categoryId: 'design' }], marks: [] }],
        ['no categoryId', { subscriptions: [{ ...REMOVED, categoryId: undefined }], marks: [] }],
        ['a readCutoff that is not a UTC time', { subscriptions: [{ ...REMOVED, readCutoff: '2026-03-01' }], marks: [] }],
        ['a createdAt that is null', { subscriptions: [{ ...REMOVED, createdAt: null }], marks: [] }],
        ['a mark without isRead', { subscriptions: [REMOVED], marks: [{ itemId: SAMPLE_UUID }] }],
    ])('%s → 400 bad_request', (_case, body) => {
        expect(httpErrorThrownBy(() => parseSubscriptionUndo(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});
