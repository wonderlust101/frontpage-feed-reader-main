// The request schemas: what each accepts, what it cleans (trims, lowercases) and what it refuses. The backend turns any
// refusal into a 400 (backend/test/lib/validation.test.ts), so these tests only check accepted or refused.

import { describe, expect, test } from 'bun:test';
import type { z } from 'zod';
import { HINTS, MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH, MAX_CUSTOM_TITLE_LENGTH, MAX_PINS, MAX_READ_BATCH, MAX_SUBSCRIPTION_BATCH, MAX_SUBSCRIPTIONS, MAX_UNDO_ENTRIES } from '../src/api';
import {
    categoriesUndoBody,
    categoryIdsBody,
    createCategoryBody,
    emailUndoBody,
    followCatalogueBody,
    markAllReadBody,
    markItemsReadBody,
    moveSubscriptionsBody,
    pinsBody,
    readUndoBody,
    removeSubscriptionsBody,
    subscribeBody,
    subscriptionUndoBody,
    updateCategoryBody,
    updatePreferencesBody,
    updateSubscriptionBody,
    uuid,
    type CategoryUndo,
    type RemovedSubscription,
} from '../src/requests';

const SAMPLE_UUID = '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b';

const OTHER_UUID = '9b2d6c1e-4f3a-4e8b-a1c2-d3e4f5a6b7c8';

const UNDO: CategoryUndo = { category: { id: SAMPLE_UUID, name: 'Design', slug: 'design', color: 'sky', position: 2, pinPosition: null, layout: null }, feedIds: [] };

const UNDO_AS_OF = '2026-03-01T10:20:00.000Z';

const REMOVED: RemovedSubscription = {
    id: SAMPLE_UUID,
    feedId: OTHER_UUID,
    customTitle: 'Mine',
    slug: 'mine',
    categoryId: null,
    readCutoff: '2026-03-01T10:00:00.123456Z',
    createdAt: '2026-02-01T09:00:00.000000Z',
    pinPosition: null,
    layout: null,
};

// Names and titles the readable-name rule refuses: control characters, or nothing visible.
const HIDDEN_CHARACTER_NAMES: [string, string][] = [['control characters only', '\u0007\u0007'], ['a NUL inside letters', 'a\u0000b'], ['zero-width spaces only', '\u200B']];

function isRefused(schema: z.ZodType, value: unknown): boolean {
    return !schema.safeParse(value).success;
}

// `count` distinct UUIDs.
function uuids(count: number): string[] {
    return Array.from({ length: count }, () => crypto.randomUUID());
}

// `count` removed subscriptions, each with its own id and feed.
function removedSubscriptions(count: number): RemovedSubscription[] {
    return uuids(count).map((id) => ({ ...REMOVED, id, feedId: crypto.randomUUID() }));
}

describe('uuid', () => {
    test('accepts a UUID in lower or upper case and lowercases it', () => {
        expect(uuid.parse(SAMPLE_UUID)).toBe(SAMPLE_UUID);
        expect(uuid.parse(SAMPLE_UUID.toUpperCase())).toBe(SAMPLE_UUID);
    });

    test.each([
        ['an empty string', ''],
        ['one character short', SAMPLE_UUID.slice(1)],
        ['one character long', `${SAMPLE_UUID}a`],
        ['a missing hyphen', SAMPLE_UUID.replace('-', '0')],
        ['braces around it', `{${SAMPLE_UUID}}`],
        ['a non-hex character', SAMPLE_UUID.replace('b', 'g')],
        ['surrounding spaces', ` ${SAMPLE_UUID} `],
        ['a number', 42],
        ['null', null],
        ['a list', [SAMPLE_UUID]],
    ])('refuses %s', (_case, value) => {
        expect(isRefused(uuid, value)).toBe(true);
    });
});

describe('request bodies', () => {
    test.each([[[]], [null], ['x'], [undefined]])('a body of %p is refused with "The request body must be a JSON object"', (body) => {
        expect(pinsBody.safeParse(body).error?.issues[0]?.message).toBe('The request body must be a JSON object');
    });
});

describe('pinsBody', () => {
    test('keeps categories and feeds in the order sent, ids lowercased, unknown fields dropped', () => {
        const pins = [
            { type: 'feed', id: OTHER_UUID.toUpperCase() },
            { type: 'category', id: SAMPLE_UUID },
        ];

        expect(pinsBody.parse({ pins, userId: 'someone-else' })).toEqual({
            pins: [
                { type: 'feed', id: OTHER_UUID },
                { type: 'category', id: SAMPLE_UUID },
            ],
        });
    });

    test('the same id may appear once as a category and once as a feed', () => {
        const pins = [
            { type: 'category', id: SAMPLE_UUID },
            { type: 'feed', id: SAMPLE_UUID },
        ];

        expect(pinsBody.parse({ pins }).pins).toHaveLength(2);
    });

    test.each([
        ['no list', {}],
        ['not a list', { pins: 'all' }],
        ['an empty list', { pins: [] }],
        ['an unknown type', { pins: [{ type: 'item', id: SAMPLE_UUID }] }],
        ['a malformed id', { pins: [{ type: 'feed', id: 'banana' }] }],
        ['a missing entry', { pins: [null] }],
        ['the same pin twice', { pins: [{ type: 'feed', id: SAMPLE_UUID }, { type: 'feed', id: SAMPLE_UUID.toUpperCase() }] }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(pinsBody, body)).toBe(true);
    });

    test(`takes up to ${MAX_PINS} pins and refuses one more`, () => {
        const pins = Array.from({ length: MAX_PINS + 1 }, () => ({ type: 'category', id: crypto.randomUUID() }));

        expect(pinsBody.parse({ pins: pins.slice(0, MAX_PINS) }).pins).toHaveLength(MAX_PINS);
        expect(isRefused(pinsBody, { pins })).toBe(true);
    });
});

describe('createCategoryBody', () => {
    test('trims the name and drops unknown fields', () => {
        expect(createCategoryBody.parse({ name: '  Design  ', userId: 'someone-else', position: 0 })).toEqual({ name: 'Design' });
    });

    test('keeps a brand color or null', () => {
        expect(createCategoryBody.parse({ name: 'A', color: 'lemon' })).toEqual({ name: 'A', color: 'lemon' });
        expect(createCategoryBody.parse({ name: 'A', color: null })).toEqual({ name: 'A', color: null });
    });

    // "é" as one letter, and as an e with an accent after it: the same to a reader, two names to the database.
    test('writes an accent one way, so names that look the same are the same', () => {
        expect(createCategoryBody.parse({ name: 'Cafe\u0301' })).toEqual({ name: 'Caf\u00e9' });
        expect(updateCategoryBody.parse({ name: 'Cafe\u0301' })).toEqual({ name: 'Caf\u00e9' });
    });

    test('accepts a name of exactly the maximum length, measured after trimming', () => {
        const name = 'x'.repeat(MAX_CATEGORY_NAME_LENGTH);

        expect(createCategoryBody.parse({ name: ` ${name} ` })).toEqual({ name });
    });

    test('accepts an emoji built with a zero-width joiner', () => {
        expect(createCategoryBody.parse({ name: 'Dev 🧑‍💻' })).toEqual({ name: 'Dev 🧑‍💻' });
    });

    test.each([undefined, '', '   ', 42, 'x'.repeat(MAX_CATEGORY_NAME_LENGTH + 1)])('refuses the name %p', (name) => {
        expect(isRefused(createCategoryBody, { name })).toBe(true);
    });

    test.each(HIDDEN_CHARACTER_NAMES)('refuses a name of %s', (_case, name) => {
        expect(isRefused(createCategoryBody, { name })).toBe(true);
    });

    // "none" is the frontend's id for No color; the API stores that as null.
    test.each(['none', 'red', 'LEMON', 3, {}])('refuses the color %p', (color) => {
        expect(isRefused(createCategoryBody, { name: 'A', color })).toBe(true);
    });
});

describe('updateCategoryBody', () => {
    test('takes a name, a color or both', () => {
        expect(updateCategoryBody.parse({ name: ' Dev ' })).toEqual({ name: 'Dev' });
        expect(updateCategoryBody.parse({ color: null })).toEqual({ color: null });
        expect(updateCategoryBody.parse({ name: 'Dev', color: 'rose' })).toEqual({ name: 'Dev', color: 'rose' });
    });

    test('takes a layout, or null to inherit', () => {
        expect(updateCategoryBody.parse({ layout: 'media' })).toEqual({ layout: 'media' });
        expect(updateCategoryBody.parse({ layout: null })).toEqual({ layout: null });
    });

    test('refuses a body with nothing to change', () => {
        expect(updateCategoryBody.safeParse({ position: 3 }).error?.issues[0]?.message).toBe('Send name, color, layout or more');
    });

    test.each<[string, unknown]>([['a blank name', { name: '' }], ['the "none" color', { color: 'none' }]])('refuses %s', (_case, body) => {
        expect(isRefused(updateCategoryBody, body)).toBe(true);
    });

    test.each(HIDDEN_CHARACTER_NAMES)('refuses a name of %s', (_case, name) => {
        expect(isRefused(updateCategoryBody, { name })).toBe(true);
    });
});

describe('categoryIdsBody (reorder and delete)', () => {
    test('keeps the order and lowercases the ids', () => {
        const [first, second] = uuids(2) as [string, string];

        expect(categoryIdsBody.parse({ ids: [second.toUpperCase(), first] })).toEqual({ ids: [second, first] });
    });

    test.each([
        ['not a list', SAMPLE_UUID],
        ['an empty list', []],
        ['more than MAX_CATEGORIES ids', uuids(MAX_CATEGORIES + 1)],
        ['a value that is not a UUID', [SAMPLE_UUID, 'design']],
        ['the same id twice, in different case', [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()]],
    ])('refuses %s', (_case, ids) => {
        expect(isRefused(categoryIdsBody, { ids })).toBe(true);
    });
});

describe('undo snapshots and slugs', () => {
    test.each(['../x', 'Tech', 'a b', '', 'x'.repeat(65)])('refuse the slug %p, and a missing one', (slug) => {
        expect(isRefused(categoriesUndoBody, { deleted: [{ ...UNDO, category: { ...UNDO.category, slug } }] })).toBe(true);
        expect(isRefused(subscriptionUndoBody, { subscriptions: [{ ...REMOVED, slug }], marks: [] })).toBe(true);
        expect(isRefused(categoriesUndoBody, { deleted: [{ ...UNDO, category: { ...UNDO.category, slug: undefined } }] })).toBe(true);
    });
});

describe('undo snapshots and layout', () => {
    test('refuse an unknown layout', () => {
        expect(isRefused(categoriesUndoBody, { deleted: [{ ...UNDO, category: { ...UNDO.category, layout: 'grid' } }] })).toBe(true);
        expect(isRefused(subscriptionUndoBody, { subscriptions: [{ ...REMOVED, layout: 'grid' }], marks: [] })).toBe(true);
    });

    test('a snapshot without layout (a tab opened before the deploy) parses to null; a layout is kept', () => {
        const old = { ...UNDO.category, layout: undefined };

        expect(categoriesUndoBody.parse({ deleted: [{ ...UNDO, category: old }] }).deleted[0]?.category.layout).toBeNull();
        expect(categoriesUndoBody.parse({ deleted: [{ ...UNDO, category: { ...old, layout: 'cards' } }] }).deleted[0]?.category.layout).toBe('cards');
        expect(subscriptionUndoBody.parse({ subscriptions: [{ ...REMOVED, layout: undefined }], marks: [] }).subscriptions[0]?.layout).toBeNull();
        expect(subscriptionUndoBody.parse({ subscriptions: [{ ...REMOVED, layout: 'media' }], marks: [] }).subscriptions[0]?.layout).toBe('media');
    });
});

describe('categoriesUndoBody', () => {
    test('an undo from before pins existed (no pinPosition) restores the category unpinned', () => {
        const category = { ...UNDO.category, pinPosition: undefined };

        expect(categoriesUndoBody.parse({ deleted: [{ ...UNDO, category }] }).deleted[0]?.category.pinPosition).toBeNull();
    });

    test('keeps a pinned category\'s place, and refuses a position that is not a whole number of 0 or more', () => {
        const pinned = { ...UNDO, category: { ...UNDO.category, pinPosition: 3 } };

        expect(categoriesUndoBody.parse({ deleted: [pinned] }).deleted[0]?.category.pinPosition).toBe(3);
        expect(isRefused(categoriesUndoBody, { deleted: [{ ...UNDO, category: { ...UNDO.category, pinPosition: -1 } }] })).toBe(true);
    });

    test('passes a well-formed undo through, lowercasing ids', () => {
        const feedId = crypto.randomUUID();

        expect(categoriesUndoBody.parse({ deleted: [{ ...UNDO, feedIds: [feedId.toUpperCase()] }] })).toEqual({ deleted: [{ ...UNDO, feedIds: [feedId] }] });
    });

    test('accepts the undos of several deletes together, which can hold every feed a reader follows', () => {
        const deleted = Array.from({ length: 4 }, () => ({ category: { ...UNDO.category, id: crypto.randomUUID() }, feedIds: uuids(MAX_SUBSCRIPTIONS / 4) }));

        expect(categoriesUndoBody.parse({ deleted }).deleted.flatMap((entry) => entry.feedIds)).toHaveLength(MAX_SUBSCRIPTIONS);
    });

    test('accepts the largest undo a delete can answer with: MAX_UNDO_ENTRIES feeds across its categories', () => {
        const half = MAX_UNDO_ENTRIES / 2;
        const deleted = [
            { ...UNDO, feedIds: uuids(half) },
            { category: { ...UNDO.category, id: crypto.randomUUID() }, feedIds: uuids(MAX_UNDO_ENTRIES - half) },
        ];

        expect(categoriesUndoBody.parse({ deleted }).deleted).toHaveLength(2);
    });

    test.each([
        ['no deleted list', {}],
        ['an empty list', { deleted: [] }],
        ['more than MAX_CATEGORIES entries', { deleted: uuids(MAX_CATEGORIES + 1).map((id) => ({ ...UNDO, category: { ...UNDO.category, id } })) }],
        ['the same category twice', { deleted: [UNDO, UNDO] }],
        ['more than MAX_SUBSCRIPTIONS feeds in total', { deleted: Array.from({ length: MAX_SUBSCRIPTIONS / MAX_UNDO_ENTRIES + 1 }, () => (
            { category: { ...UNDO.category, id: crypto.randomUUID() }, feedIds: uuids(MAX_UNDO_ENTRIES) }
        )) }],
        ['an entry that is not an object', { deleted: ['design'] }],
        ['a missing entry', { deleted: [null] }],
        ['no category', { deleted: [{ feedIds: [] }] }],
        ['a category id that is not a UUID', { deleted: [{ ...UNDO, category: { ...UNDO.category, id: 'design' } }] }],
        ['a negative position', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: -1 } }] }],
        ['a negative pinPosition', { deleted: [{ ...UNDO, category: { ...UNDO.category, pinPosition: -1 } }] }],
        ['a fractional pinPosition', { deleted: [{ ...UNDO, category: { ...UNDO.category, pinPosition: 1.5 } }] }],
        ['a pinPosition sent as text', { deleted: [{ ...UNDO, category: { ...UNDO.category, pinPosition: '2' } }] }],
        ['a pinPosition past the integer range', { deleted: [{ ...UNDO, category: { ...UNDO.category, pinPosition: 2 ** 31 } }] }],
        ['a fractional position', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: 1.5 } }] }],
        ['a position past what Postgres can store', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: 1e10 } }] }],
        ['a position sent as text', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: '1' } }] }],
        ['a blank name', { deleted: [{ ...UNDO, category: { ...UNDO.category, name: ' ' } }] }],
        ['a name of zero-width spaces', { deleted: [{ ...UNDO, category: { ...UNDO.category, name: '\u200B' } }] }],
        ['a name with a control character', { deleted: [{ ...UNDO, category: { ...UNDO.category, name: 'a\u0007b' } }] }],
        ['an unknown color', { deleted: [{ ...UNDO, category: { ...UNDO.category, color: 'none' } }] }],
        ['no feedIds', { deleted: [{ category: UNDO.category }] }],
        ['too many feedIds in one entry', { deleted: [{ ...UNDO, feedIds: uuids(MAX_UNDO_ENTRIES + 1) }] }],
        ['a feed id that is not a UUID', { deleted: [{ ...UNDO, feedIds: ['feed'] }] }],
        ["the single delete's undo sent without the list around it", UNDO],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(categoriesUndoBody, body)).toBe(true);
    });
});

describe('subscribeBody', () => {
    test('keeps the url and drops unknown fields', () => {
        expect(subscribeBody.parse({ url: 'css-tricks.com/feed', userId: 'someone-else', extra: 1 })).toEqual({ url: 'css-tricks.com/feed' });
    });

    test('keeps a category id (lowercased) or null', () => {
        expect(subscribeBody.parse({ url: 'a.test', categoryId: SAMPLE_UUID.toUpperCase() })).toEqual({ url: 'a.test', categoryId: SAMPLE_UUID });
        expect(subscribeBody.parse({ url: 'a.test', categoryId: null })).toEqual({ url: 'a.test', categoryId: null });
    });

    test('a missing or non-string url becomes "", which the service answers with invalid_url', () => {
        expect(subscribeBody.parse({})).toEqual({ url: '' });
        expect(subscribeBody.parse({ url: 42 })).toEqual({ url: '' });
    });

    test.each([undefined, null, 'https://a.test', [['https://a.test']], 42])('refuses the body %p', (body) => {
        expect(isRefused(subscribeBody, body)).toBe(true);
    });

    test.each([5, 'design', '', {}])('refuses the categoryId %p', (categoryId) => {
        expect(isRefused(subscribeBody, { url: 'a.test', categoryId })).toBe(true);
    });
});

describe('followCatalogueBody', () => {
    test('lowercases the ids, and takes the same one twice (it counts once)', () => {
        expect(followCatalogueBody.parse({ feedIds: [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()] })).toEqual({ feedIds: [SAMPLE_UUID, SAMPLE_UUID] });
    });

    test('accepts 200 ids', () => {
        expect(followCatalogueBody.parse({ feedIds: uuids(200) }).feedIds).toHaveLength(200);
    });

    test.each([
        ['not a list', { feedIds: SAMPLE_UUID }],
        ['an empty list', { feedIds: [] }],
        ['201 ids', { feedIds: uuids(201) }],
        ['a value that is not a UUID', { feedIds: ['feed'] }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(followCatalogueBody, body)).toBe(true);
    });
});

describe('updatePreferencesBody', () => {
    test('takes a layout, an uncategorizedLayout (or null) or both', () => {
        expect(updatePreferencesBody.parse({ layout: 'cards' })).toEqual({ layout: 'cards' });
        expect(updatePreferencesBody.parse({ uncategorizedLayout: null })).toEqual({ uncategorizedLayout: null });
        expect(updatePreferencesBody.parse({ layout: 'list', uncategorizedLayout: 'media' })).toEqual({ layout: 'list', uncategorizedLayout: 'media' });
    });

    test('takes hints, each once', () => {
        expect(updatePreferencesBody.parse({ seen: ['welcome', 'tip-feed', 'welcome'] })).toEqual({ seen: ['welcome', 'tip-feed'] });
        expect(updatePreferencesBody.parse({ seen: [...HINTS] })).toEqual({ seen: [...HINTS] });
    });

    test.each<[string, unknown]>([['no hints', []], ['an unknown hint', ['tour-guide']], ['more hints than there are', [...HINTS, 'welcome']], ['a hint outside a list', 'welcome']])('refuses %s', (_case, seen) => {
        expect(isRefused(updatePreferencesBody, { seen })).toBe(true);
    });

    test('refuses a body with nothing to change', () => {
        expect(updatePreferencesBody.safeParse({}).error?.issues[0]?.message).toBe('Send at least one of layout, uncategorizedLayout or seen');
    });

    test.each<[string, unknown]>([['a null layout', { layout: null }], ['an unknown layout', { layout: 'grid' }], ['a numeric layout', { layout: 1 }]])('refuses %s', (_case, body) => {
        expect(isRefused(updatePreferencesBody, body)).toBe(true);
    });
});

describe('updateSubscriptionBody', () => {
    test('takes a layout', () => {
        expect(updateSubscriptionBody.parse({ layout: 'cards' })).toEqual({ layout: 'cards' });
        expect(updateSubscriptionBody.safeParse({}).error?.issues[0]?.message).toBe('Send customTitle, categoryId, layout or more');
    });

    test('trims the custom title', () => {
        expect(updateSubscriptionBody.parse({ customTitle: '  My CSS  ' })).toEqual({ customTitle: 'My CSS' });
    });

    test('an empty or blank title clears it (null), and so does null', () => {
        expect(updateSubscriptionBody.parse({ customTitle: '' })).toEqual({ customTitle: null });
        expect(updateSubscriptionBody.parse({ customTitle: '   ' })).toEqual({ customTitle: null });
        expect(updateSubscriptionBody.parse({ customTitle: null })).toEqual({ customTitle: null });
    });

    test('accepts a title of exactly the maximum length, measured after trimming, and an emoji with a joiner', () => {
        const title = 'x'.repeat(MAX_CUSTOM_TITLE_LENGTH);

        expect(updateSubscriptionBody.parse({ customTitle: ` ${title} ` })).toEqual({ customTitle: title });
        expect(updateSubscriptionBody.parse({ customTitle: 'Dev 🧑‍💻' })).toEqual({ customTitle: 'Dev 🧑‍💻' });
    });

    test('refuses a title one character too long, naming customTitle', () => {
        expect(updateSubscriptionBody.safeParse({ customTitle: 'x'.repeat(MAX_CUSTOM_TITLE_LENGTH + 1) }).error?.issues[0]?.path).toEqual(['customTitle']);
    });

    test.each(HIDDEN_CHARACTER_NAMES)('refuses a title of %s', (_case, customTitle) => {
        expect(isRefused(updateSubscriptionBody, { customTitle })).toBe(true);
    });

    test('moves to a category (lowercased), or to Uncategorized with null', () => {
        expect(updateSubscriptionBody.parse({ categoryId: SAMPLE_UUID.toUpperCase() })).toEqual({ categoryId: SAMPLE_UUID });
        expect(updateSubscriptionBody.parse({ categoryId: null })).toEqual({ categoryId: null });
    });

    test('changes both fields at once and drops unknown ones', () => {
        expect(updateSubscriptionBody.parse({ customTitle: 'A', categoryId: null, feedId: SAMPLE_UUID })).toEqual({ customTitle: 'A', categoryId: null });
    });

    test.each([{}, { feedId: SAMPLE_UUID }])('refuses a body with neither field (%p)', (body) => {
        expect(updateSubscriptionBody.safeParse(body).error?.issues[0]?.message).toBe('Send customTitle, categoryId, layout or more');
    });

    test.each([{ customTitle: 5 }, { customTitle: ['A'] }, { categoryId: 5 }, { categoryId: 'abc' }])('refuses %p', (body) => {
        expect(isRefused(updateSubscriptionBody, body)).toBe(true);
    });

    test.each([undefined, null, 'title', [[]]])('refuses the body %p', (body) => {
        expect(isRefused(updateSubscriptionBody, body)).toBe(true);
    });
});

describe('moveSubscriptionsBody', () => {
    test('lowercases the ids and the category id', () => {
        expect(moveSubscriptionsBody.parse({ ids: [SAMPLE_UUID.toUpperCase()], categoryId: OTHER_UUID.toUpperCase() })).toEqual({
            ids: [SAMPLE_UUID],
            categoryId: OTHER_UUID,
        });
    });

    test('null moves them to Uncategorized', () => {
        expect(moveSubscriptionsBody.parse({ ids: [SAMPLE_UUID], categoryId: null })).toEqual({ ids: [SAMPLE_UUID], categoryId: null });
    });

    test('accepts MAX_SUBSCRIPTION_BATCH ids', () => {
        expect(moveSubscriptionsBody.parse({ ids: uuids(MAX_SUBSCRIPTION_BATCH), categoryId: null }).ids).toHaveLength(MAX_SUBSCRIPTION_BATCH);
    });

    test.each([
        ['no categoryId (null must be said out loud)', { ids: [SAMPLE_UUID] }],
        ['a categoryId that is not a UUID', { ids: [SAMPLE_UUID], categoryId: 'design' }],
        ['an empty list', { ids: [], categoryId: null }],
        ['one id too many', { ids: uuids(MAX_SUBSCRIPTION_BATCH + 1), categoryId: null }],
        ['the same id twice, in different case', { ids: [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()], categoryId: null }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(moveSubscriptionsBody, body)).toBe(true);
    });
});

describe('removeSubscriptionsBody', () => {
    test('lowercases the ids', () => {
        expect(removeSubscriptionsBody.parse({ ids: [SAMPLE_UUID.toUpperCase()] })).toEqual({ ids: [SAMPLE_UUID] });
    });

    test.each([0, 16])('takes %p categories to delete if empty', (count) => {
        expect(removeSubscriptionsBody.parse({ ids: [SAMPLE_UUID], emptyCategoryIds: uuids(count) }).emptyCategoryIds).toHaveLength(count);
    });

    test.each([
        ['not a list', { ids: SAMPLE_UUID }],
        ['an empty list', { ids: [] }],
        ['one id too many', { ids: uuids(MAX_SUBSCRIPTION_BATCH + 1) }],
        ['a value that is not a UUID', { ids: ['feed'] }],
        ['the same id twice', { ids: [SAMPLE_UUID, SAMPLE_UUID] }],
        ['17 categories', { ids: [SAMPLE_UUID], emptyCategoryIds: uuids(17) }],
        ['a category that is not a UUID', { ids: [SAMPLE_UUID], emptyCategoryIds: ['science'] }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(removeSubscriptionsBody, body)).toBe(true);
    });
});

describe('subscriptionUndoBody', () => {
    test('an undo from before pins existed (no pinPosition) restores the feed unpinned; a pinned one keeps its place', () => {
        const old = { ...REMOVED, pinPosition: undefined };

        expect(subscriptionUndoBody.parse({ subscriptions: [old], marks: [] }).subscriptions[0]?.pinPosition).toBeNull();
        expect(subscriptionUndoBody.parse({ subscriptions: [{ ...REMOVED, pinPosition: 4 }], marks: [] }).subscriptions[0]?.pinPosition).toBe(4);
    });

    test('passes a well-formed undo through, lowercasing ids and keeping microseconds', () => {
        const categoryId = crypto.randomUUID();
        const itemId = crypto.randomUUID();
        const shouting = { ...REMOVED, id: SAMPLE_UUID.toUpperCase(), categoryId: categoryId.toUpperCase() };
        const sent = { subscriptions: [shouting], marks: [{ itemId, isRead: false }] };

        expect(subscriptionUndoBody.parse(sent)).toEqual({ subscriptions: [{ ...REMOVED, categoryId }], marks: [{ itemId, isRead: false }] });
    });

    test('accepts the largest undo a remove can answer with', () => {
        const undo = subscriptionUndoBody.parse({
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
        ['a missing entry', { subscriptions: [null], marks: [] }],
        ['an id that is not a UUID', { subscriptions: [{ ...REMOVED, id: 'mine' }], marks: [] }],
        ['a feedId that is not a UUID', { subscriptions: [{ ...REMOVED, feedId: 'feed' }], marks: [] }],
        ['a title over the maximum', { subscriptions: [{ ...REMOVED, customTitle: 'x'.repeat(MAX_CUSTOM_TITLE_LENGTH + 1) }], marks: [] }],
        ['a title of zero-width spaces', { subscriptions: [{ ...REMOVED, customTitle: '\u200B' }], marks: [] }],
        ['a title with a control character', { subscriptions: [{ ...REMOVED, customTitle: 'a\u0007b' }], marks: [] }],
        ['no customTitle', { subscriptions: [{ ...REMOVED, customTitle: undefined }], marks: [] }],
        ['a categoryId that is not a UUID', { subscriptions: [{ ...REMOVED, categoryId: 'design' }], marks: [] }],
        ['no categoryId', { subscriptions: [{ ...REMOVED, categoryId: undefined }], marks: [] }],
        ['a readCutoff that is not a UTC time', { subscriptions: [{ ...REMOVED, readCutoff: '2026-03-01' }], marks: [] }],
        ['a createdAt that is null', { subscriptions: [{ ...REMOVED, createdAt: null }], marks: [] }],
        ['a createdAt in year 0000, which Postgres cannot store', { subscriptions: [{ ...REMOVED, createdAt: '0000-03-01T10:00:00Z' }], marks: [] }],
        ['a readCutoff on a day that does not exist', { subscriptions: [{ ...REMOVED, readCutoff: '2026-02-30T10:00:00Z' }], marks: [] }],
        ['a readCutoff with more than microseconds', { subscriptions: [{ ...REMOVED, readCutoff: '2026-03-01T10:00:00.1234567Z' }], marks: [] }],
        ['a readCutoff with a time zone offset', { subscriptions: [{ ...REMOVED, readCutoff: '2026-03-01T10:00:00+01:00' }], marks: [] }],
        ['a mark without isRead', { subscriptions: [REMOVED], marks: [{ itemId: SAMPLE_UUID }] }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(subscriptionUndoBody, body)).toBe(true);
    });
});

describe('markItemsReadBody', () => {
    test('reads the ids and the state, lowercasing ids and keeping each once', () => {
        expect(markItemsReadBody.parse({ itemIds: [SAMPLE_UUID, SAMPLE_UUID.toUpperCase(), OTHER_UUID], isRead: false })).toEqual({
            itemIds: [SAMPLE_UUID, OTHER_UUID],
            isRead: false,
        });
    });

    test(`accepts exactly ${MAX_READ_BATCH} ids`, () => {
        expect(markItemsReadBody.parse({ itemIds: uuids(MAX_READ_BATCH), isRead: true }).itemIds).toHaveLength(MAX_READ_BATCH);
    });

    test.each([
        ['no itemIds', { isRead: true }],
        ['itemIds that is not a list', { itemIds: SAMPLE_UUID, isRead: true }],
        ['an empty list', { itemIds: [], isRead: true }],
        [`${MAX_READ_BATCH + 1} ids, even the same one`, { itemIds: Array.from({ length: MAX_READ_BATCH + 1 }, () => SAMPLE_UUID), isRead: true }],
        ['an id that is not a UUID', { itemIds: [SAMPLE_UUID, 'nope'], isRead: true }],
        ['an id that is not a string', { itemIds: [42], isRead: true }],
        ['no isRead', { itemIds: [SAMPLE_UUID] }],
        ['isRead as a string', { itemIds: [SAMPLE_UUID], isRead: 'true' }],
        ['a body that is not an object', [SAMPLE_UUID]],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(markItemsReadBody, body)).toBe(true);
    });
});

describe('markAllReadBody', () => {
    test('an empty body marks everything; a feed or a category narrows it; asOf may be in the future', () => {
        expect(markAllReadBody.parse({})).toEqual({});
        expect(markAllReadBody.parse({ feed: SAMPLE_UUID, asOf: '2999-01-01T00:00:00Z' })).toEqual({ feed: SAMPLE_UUID, asOf: '2999-01-01T00:00:00Z' });
        expect(markAllReadBody.parse({ category: 'uncategorized' })).toEqual({ category: 'uncategorized' });
    });

    test('refuses a feed and a category together', () => {
        expect(markAllReadBody.safeParse({ feed: SAMPLE_UUID, category: 'uncategorized' }).error?.issues[0]?.message).toBe('Mark a feed or a category as read, not both');
    });

    test.each([
        ['a feed that is not a string', { feed: 1 }],
        ['a category that is null', { category: null }],
        ['an asOf in year 0000, which Postgres cannot store', { asOf: '0000-03-01T10:00:00Z' }],
        ['an asOf with an offset', { asOf: '2026-03-01T10:00:00+02:00' }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(markAllReadBody, body)).toBe(true);
    });
});

describe('readUndoBody', () => {
    test('reads cutoffs (a time or null) and marks, lowercasing ids', () => {
        const undo = {
            asOf: UNDO_AS_OF,
            cutoffs: [
                { feedId: SAMPLE_UUID.toUpperCase(), readCutoff: '2026-03-01T10:00:00.123456Z' },
                { feedId: OTHER_UUID, readCutoff: null },
            ],
            marks: [{ itemId: SAMPLE_UUID, isRead: false }],
        };

        expect(readUndoBody.parse(undo)).toEqual({
            asOf: UNDO_AS_OF,
            cutoffs: [
                { feedId: SAMPLE_UUID, readCutoff: '2026-03-01T10:00:00.123456Z' },
                { feedId: OTHER_UUID, readCutoff: null },
            ],
            marks: [{ itemId: SAMPLE_UUID, isRead: false }],
        });
    });

    test('empty lists are a valid (empty) undo', () => {
        expect(readUndoBody.parse({ asOf: UNDO_AS_OF, cutoffs: [], marks: [] })).toEqual({ asOf: UNDO_AS_OF, cutoffs: [], marks: [] });
    });

    test.each([
        ['no asOf', { cutoffs: [], marks: [] }],
        ['an asOf that is not a UTC time', { asOf: '2026-03-01', cutoffs: [], marks: [] }],
        ['an asOf in year 0000, which Postgres cannot store', { asOf: '0000-03-01T10:00:00Z', cutoffs: [], marks: [] }],
        ['no cutoffs', { asOf: UNDO_AS_OF, marks: [] }],
        ['no marks', { asOf: UNDO_AS_OF, cutoffs: [] }],
        ['more than MAX_UNDO_ENTRIES cutoffs', { asOf: UNDO_AS_OF, cutoffs: uuids(MAX_UNDO_ENTRIES + 1).map((feedId) => ({ feedId, readCutoff: null })), marks: [] }],
        ['more than MAX_UNDO_ENTRIES marks', { asOf: UNDO_AS_OF, cutoffs: [], marks: uuids(MAX_UNDO_ENTRIES + 1).map((itemId) => ({ itemId, isRead: true })) }],
        ['a cutoff without a feedId', { asOf: UNDO_AS_OF, cutoffs: [{ readCutoff: null }], marks: [] }],
        ['a cutoff without readCutoff', { asOf: UNDO_AS_OF, cutoffs: [{ feedId: SAMPLE_UUID }], marks: [] }],
        ['a cutoff that is not a time', { asOf: UNDO_AS_OF, cutoffs: [{ feedId: SAMPLE_UUID, readCutoff: 'yesterday' }], marks: [] }],
        ['a cutoff in year 0000', { asOf: UNDO_AS_OF, cutoffs: [{ feedId: SAMPLE_UUID, readCutoff: '0000-03-01T10:00:00Z' }], marks: [] }],
        ['a cutoff entry that is a string', { asOf: UNDO_AS_OF, cutoffs: [SAMPLE_UUID], marks: [] }],
        ['a cutoff entry that is null', { asOf: UNDO_AS_OF, cutoffs: [null], marks: [] }],
        ['a mark with a bad itemId', { asOf: UNDO_AS_OF, cutoffs: [], marks: [{ itemId: 'nope', isRead: true }] }],
        ['a mark without isRead', { asOf: UNDO_AS_OF, cutoffs: [], marks: [{ itemId: SAMPLE_UUID }] }],
        [
            'a feed listed twice (in any case)',
            {
                asOf: UNDO_AS_OF,
                cutoffs: [
                    { feedId: SAMPLE_UUID, readCutoff: null },
                    { feedId: SAMPLE_UUID.toUpperCase(), readCutoff: null },
                ],
                marks: [],
            },
        ],
        [
            'an item listed twice',
            {
                asOf: UNDO_AS_OF,
                cutoffs: [],
                marks: [
                    { itemId: SAMPLE_UUID, isRead: true },
                    { itemId: SAMPLE_UUID, isRead: false },
                ],
            },
        ],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(readUndoBody, body)).toBe(true);
    });
});

describe('emailUndoBody', () => {
    test.each([[{ token: 'abc' }, false], [{}, true], [{ token: '' }, true], [{ token: 42 }, true], [{ token: 'x'.repeat(101) }, true], [{ token: 'abc', deletesNewAccount: 'yes' }, true]])('%j refused: %p', (body, refused) => {
        expect(isRefused(emailUndoBody, body)).toBe(refused);
    });
});
