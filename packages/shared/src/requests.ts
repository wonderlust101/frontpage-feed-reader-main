// Request bodies as Zod schemas, with their types inferred from them. index.ts re-exports the types only, so the browser
// never loads Zod. A schema may trim, lowercase or default a value, but never change its type.

import { z } from 'zod';
import {
    CATEGORY_COLORS,
    HINTS,
    MAX_CATEGORIES,
    MAX_CATEGORY_NAME_LENGTH,
    MAX_CUSTOM_TITLE_LENGTH,
    MAX_PINS,
    MAX_READ_BATCH,
    MAX_SUBSCRIPTION_BATCH,
    MAX_SUBSCRIPTIONS,
    MAX_UNDO_ENTRIES,
    PAGE_LAYOUTS,
    isReadableName,
    type Category,
} from './api';
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from './slug';

// A pinned category, or a pinned feed by the reader's subscription id.
export type PinTarget = z.infer<typeof pinTarget>;

export type PinsRequest = z.infer<typeof pinsBody>;

export type CreateCategoryRequest = z.infer<typeof createCategoryBody>;

export type UpdatePreferencesRequest = z.infer<typeof updatePreferencesBody>;

export type UpdateCategoryRequest = z.infer<typeof updateCategoryBody>;

// PUT /api/categories/order (every one of the reader's category ids, in the new order) and POST /api/categories/delete.
export type CategoryIdsRequest = z.infer<typeof categoryIdsBody>;

// What deleting a category changed. To undo, POST it to /api/categories/restore inside a CategoriesUndo.
export type CategoryUndo = z.infer<typeof categoryUndo>;

// One or more deleted categories, as POST /api/categories/restore takes them. `deleted` lists them in the order they
// were deleted, oldest first: two that ended up with the same position are put back in their original order that way.
export type CategoriesUndo = z.infer<typeof categoriesUndoBody>;

export type EmailUndoRequest = z.infer<typeof emailUndoBody>;

export type SubscribeRequest = z.infer<typeof subscribeBody>;

export type FollowCatalogueRequest = z.infer<typeof followCatalogueBody>;

export type UpdateSubscriptionRequest = z.infer<typeof updateSubscriptionBody>;

// Moves every listed subscription to one category (null = Uncategorized), or none of them.
export type MoveSubscriptionsRequest = z.infer<typeof moveSubscriptionsBody>;

// Sets every listed subscription's layout (null = its category's). One that isn't the reader's anymore is skipped.
export type SetLayoutsRequest = z.infer<typeof setLayoutsBody>;

export type RemoveSubscriptionsRequest = z.infer<typeof removeSubscriptionsBody>;

// A removed subscription as it was; `readCutoff` and `createdAt` keep Postgres's microseconds.
export type RemovedSubscription = z.infer<typeof removedSubscription>;

// What removing feeds deleted: the subscriptions and the reader's read marks on them. POST it unchanged to
// /api/subscriptions/restore to undo.
export type SubscriptionUndo = z.infer<typeof subscriptionUndoBody>;

export type MarkItemsReadRequest = z.infer<typeof markItemsReadBody>;

// No feed and no category marks everything. `category` takes UNCATEGORIZED too.
export type MarkAllReadRequest = z.infer<typeof markAllReadBody>;

// What "mark all as read" changed. Send it back unchanged to undo; `readCutoff` keeps Postgres's microseconds.
export type ReadUndo = z.infer<typeof readUndoBody>;

const HIDDEN_CHARACTERS = 'has hidden characters or nothing visible';

// Postgres's integer maximum.
const MAX_PIN_POSITION = 2 ** 31 - 1;

// Postgres's integer maximum, less the 1 a restore adds when it shifts the categories after it.
const MAX_CATEGORY_POSITION = 2 ** 31 - 2;

// Lowercased, as Postgres returns them, so ids compare cleanly in lists and sets.
export const uuid = z.guid({ error: 'Invalid id' }).toLowerCase();

// UTC with up to microseconds (27 characters), the form the API sends; real dates only (no Feb 30), and no year 0000,
// which Postgres can't store.
export const utcTimestamp = z.iso.datetime().max(27).refine((value) => !value.startsWith('0000'), 'year 0000 does not exist');

// The read marks an undo puts back (mark-all's, and removed feeds'): at most MAX_UNDO_ENTRIES, each item once.
const undoMarks = z
    .array(z.object({ itemId: uuid, isRead: z.boolean() }))
    .max(MAX_UNDO_ENTRIES)
    .refine((marks) => isDistinct(marks.map((mark) => mark.itemId)), 'lists an item twice');

const pageLayout = z.enum(PAGE_LAYOUTS);

// A pin position inside an undo. null when missing: an undo made before pins existed (a tab left open across a deploy)
// still restores, just unpinned.
const pinPosition = z.int().min(0).max(MAX_PIN_POSITION).nullable().default(null);

// A layout in an undo: null when missing, like pinPosition, for a tab opened before layouts existed.
const undoLayout = pageLayout.nullable().default(null);

const pinTarget = z.object({ type: z.enum(['category', 'feed']), id: uuid });

// POST /api/pins (pin, after the last pin), POST /api/pins/delete (unpin) and PUT /api/pins/order (every pinned
// target, in the new order).
export const pinsBody = requestBody({
    pins: z
        .array(pinTarget)
        .min(1)
        .max(MAX_PINS)
        .refine((pins) => isDistinct(pins.map((pin) => `${pin.type}:${pin.id}`)), 'lists a category or feed twice'),
});

// An undo's address part: it comes back from the browser, so its shape is checked like every other field.
const slug = z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

// normalize: "é" can be one letter or two, and names that look the same must be the same to the unique index.
const categoryName = z.string().trim().normalize().min(1).max(MAX_CATEGORY_NAME_LENGTH).refine(isReadableName, HIDDEN_CHARACTERS);

// A brand field id, or null for "No color". The frontend's own "none" id is not stored.
const categoryColor = z.enum(CATEGORY_COLORS).nullable();

export const createCategoryBody = requestBody({ name: categoryName, color: categoryColor.optional() });

export const updateCategoryBody = requestBody({
    name: categoryName.optional(),
    color: categoryColor.optional(),
    layout: pageLayout.nullable().optional(),
}).refine(
    (changes) => changes.name !== undefined || changes.color !== undefined || changes.layout !== undefined,
    'Send name, color, layout or more',
);

// All items always has a layout, so `layout` is never null; `uncategorizedLayout: null` makes Uncategorized inherit it.
// `seen` adds to the reader's list, never removes.
export const updatePreferencesBody = requestBody({
    layout: pageLayout.optional(),
    uncategorizedLayout: pageLayout.nullable().optional(),
    seen: z
        .array(z.enum(HINTS))
        .min(1)
        .max(HINTS.length)
        .transform((hints) => [...new Set(hints)])
        .optional(),
}).refine(
    (changes) => changes.layout !== undefined || changes.uncategorizedLayout !== undefined || changes.seen !== undefined,
    'Send at least one of layout, uncategorizedLayout or seen',
);

export const categoryIdsBody = requestBody({ ids: idList(MAX_CATEGORIES, 1) });

// The category as the delete answered with it. It comes back from the client, so every field is checked again.
const deletedCategory = z.object({
    id: uuid,
    name: categoryName,
    slug,
    color: categoryColor,
    position: z.int().min(0).max(MAX_CATEGORY_POSITION),
    pinPosition,
    layout: undoLayout,
}) satisfies z.ZodType<Category>;

const categoryUndo = z.object({ category: deletedCategory, feedIds: idList(MAX_UNDO_ENTRIES, 0) });

// One delete's feeds are capped like the delete capped them. Deletes made close together are undone as one, and can hold every
// feed the reader follows.
export const categoriesUndoBody = requestBody({
    deleted: z
        .array(categoryUndo)
        .min(1)
        .max(MAX_CATEGORIES)
        .refine((entries) => isDistinct(entries.map((entry) => entry.category.id)), 'lists a category twice')
        .refine((entries) => entries.reduce((total, entry) => total + entry.feedIds.length, 0) <= MAX_SUBSCRIPTIONS, `holds more than ${MAX_SUBSCRIPTIONS} feeds`),
});

// Trimmed; "" becomes null, so the feed's own title shows again.
const customTitle = z
    .string()
    .trim()
    .max(MAX_CUSTOM_TITLE_LENGTH)
    .refine((title) => title === '' || isReadableName(title), HIDDEN_CHARACTERS)
    .transform((title) => title || null)
    .nullable();

// A url that isn't a string becomes "", which parseFeedUrl answers with `invalid_url`.
export const subscribeBody = requestBody({ url: z.string().catch(''), categoryId: uuid.nullable().optional() });

// Feeds of the guest catalogue, all followed or none. An id sent twice counts once.
export const followCatalogueBody = requestBody({ feedIds: z.array(uuid).min(1).max(200) });

export const updateSubscriptionBody = requestBody({
    customTitle: customTitle.optional(),
    categoryId: uuid.nullable().optional(),
    layout: pageLayout.nullable().optional(),
}).refine(
    (changes) => changes.customTitle !== undefined || changes.categoryId !== undefined || changes.layout !== undefined,
    'Send customTitle, categoryId, layout or more',
);

// `categoryId` is required here: null moves them to Uncategorized.
export const moveSubscriptionsBody = requestBody({ ids: idList(MAX_SUBSCRIPTION_BATCH, 1), categoryId: uuid.nullable() });

export const setLayoutsBody = requestBody({ ids: idList(MAX_SUBSCRIPTION_BATCH, 1), layout: pageLayout.nullable() });

// `emptyCategoryIds`: the categories a follow made (at most the catalogue's 16), deleted too if they are left empty.
export const removeSubscriptionsBody = requestBody({ ids: idList(MAX_SUBSCRIPTION_BATCH, 1), emptyCategoryIds: idList(16, 0).optional() });

const removedSubscription = z.object({
    id: uuid,
    feedId: uuid,
    customTitle,
    slug,
    categoryId: uuid.nullable(),
    readCutoff: utcTimestamp.nullable(),
    createdAt: utcTimestamp,
    pinPosition,
    layout: undoLayout,
});

// It comes back from the client, so every field is checked again.
export const subscriptionUndoBody = requestBody({
    subscriptions: z
        .array(removedSubscription)
        .min(1)
        .max(MAX_UNDO_ENTRIES)
        .refine((removed) => isDistinct(removed.map((entry) => entry.id)) && isDistinct(removed.map((entry) => entry.feedId)), 'lists a subscription or a feed twice'),
    marks: undoMarks,
});

// Ids are lowercased and de-duplicated, so each item is written once and matches the ids Postgres returns.
export const markItemsReadBody = requestBody({
    itemIds: z
        .array(uuid)
        .min(1)
        .max(MAX_READ_BATCH)
        .transform((ids) => [...new Set(ids)]),
    isRead: z.boolean(),
});

// `asOf` may be in the future; the service caps it at the current time.
export const markAllReadBody = requestBody({ feed: z.string().optional(), category: z.string().optional(), asOf: utcTimestamp.optional() }).refine(
    (body) => body.feed === undefined || body.category === undefined,
    'Mark a feed or a category as read, not both',
);

// The token from the link in the "your email was changed" email. `deletesNewAccount`: an unconfirmed account that was started
// with the old email since may go.
export const emailUndoBody = requestBody({ token: z.string().min(1).max(100), deletesNewAccount: z.boolean().default(false) });

// It comes back from the client, so every field is checked again.
export const readUndoBody = requestBody({
    asOf: utcTimestamp,
    cutoffs: z
        .array(z.object({ feedId: uuid, readCutoff: utcTimestamp.nullable() }))
        .max(MAX_UNDO_ENTRIES)
        .refine((cutoffs) => isDistinct(cutoffs.map((cutoff) => cutoff.feedId)), 'lists a feed twice'),
    marks: undoMarks,
});

// A JSON object with these fields; anything else in it is dropped.
function requestBody<T extends z.ZodRawShape>(shape: T) {
    return z.object(shape, { error: 'The request body must be a JSON object' });
}

// min to max ids, each once.
function idList(max: number, min: number) {
    return z.array(uuid).min(min).max(max).refine(isDistinct, 'lists an id twice');
}

function isDistinct(values: readonly unknown[]): boolean {
    return new Set(values).size === values.length;
}
