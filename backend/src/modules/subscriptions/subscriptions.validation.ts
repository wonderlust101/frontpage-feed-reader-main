// Unknown fields are dropped. An id in the URL that isn't a UUID is a 404, like another reader's id; ids in a body are
// lowercased, as Postgres returns them. The feed URL itself is checked by parseFeedUrl in the service.

import {
    MAX_CUSTOM_TITLE_LENGTH,
    MAX_SUBSCRIPTION_BATCH,
    MAX_UNDO_ENTRIES,
    type MoveSubscriptionsRequest,
    type RemovedSubscription,
    type RemoveSubscriptionsRequest,
    type SubscribeRequest,
    type SubscriptionUndo,
    type UpdateSubscriptionRequest,
} from '@frontpage/shared';
import { requireJsonObject } from '../../lib/request-body';
import { isUtcTimestamp } from '../../lib/utc-timestamp';
import { isUuid, parseUuidList, requireUuid } from '../../lib/uuid';
import { BadRequestError } from '../../errors';
import { parseUndoMarks } from '../items/items.validation';
import { parsePinPosition } from '../pins/pins.validation';

export function parseSubscriptionId(value: string): string {
    return requireUuid(value, 'not_found', 'Subscription not found');
}

// A url that isn't a string becomes "", which parseFeedUrl rejects as `invalid_url`.
export function parseSubscribeRequest(body: unknown): SubscribeRequest {
    const fields = requireJsonObject(body);
    const request: SubscribeRequest = { url: typeof fields.url === 'string' ? fields.url : '' };

    if (fields.categoryId !== undefined)
        request.categoryId = parseCategoryId(fields.categoryId);

    return request;
}

// The title is trimmed and "" becomes null, so the feed's own title shows again.
export function parseUpdateSubscriptionRequest(body: unknown): UpdateSubscriptionRequest {
    const fields = requireJsonObject(body);
    const changes: UpdateSubscriptionRequest = {};

    if (fields.customTitle !== undefined)
        changes.customTitle = parseCustomTitle(fields.customTitle);

    if (fields.categoryId !== undefined)
        changes.categoryId = parseCategoryId(fields.categoryId);

    if (Object.keys(changes).length === 0)
        throw new BadRequestError('bad_request', 'Send customTitle, categoryId or both');

    return changes;
}

// `categoryId` is required here: null moves them to Uncategorized.
export function parseMoveSubscriptionsRequest(body: unknown): MoveSubscriptionsRequest {
    const fields = requireJsonObject(body);

    return { ids: parseUuidList(fields.ids, 'ids', MAX_SUBSCRIPTION_BATCH, 1), categoryId: parseCategoryId(fields.categoryId)?.toLowerCase() ?? null };
}

export function parseRemoveSubscriptionsRequest(body: unknown): RemoveSubscriptionsRequest {
    const { ids } = requireJsonObject(body);

    return { ids: parseUuidList(ids, 'ids', MAX_SUBSCRIPTION_BATCH, 1) };
}

// The `undo` a remove answered with. It comes back from the client, so every field is checked again.
export function parseSubscriptionUndo(body: unknown): SubscriptionUndo {
    const fields = requireJsonObject(body);
    const entries = fields.subscriptions;

    if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_UNDO_ENTRIES)
        throw new BadRequestError('bad_request', `subscriptions must be a list of 1 to ${MAX_UNDO_ENTRIES} entries`);

    const removed = entries.map(parseRemovedSubscription);
    const ids = new Set(removed.map((subscription) => subscription.id));
    const feedIds = new Set(removed.map((subscription) => subscription.feedId));

    if (ids.size !== removed.length || feedIds.size !== removed.length)
        throw new BadRequestError('bad_request', 'A subscription or a feed is listed twice');

    return { subscriptions: removed, marks: parseUndoMarks(fields.marks) };
}

// A category id, or null for Uncategorized; throws `bad_request` for anything else.
function parseCategoryId(value: unknown): string | null {
    if (value === null || isUuid(value))
        return value;

    throw new BadRequestError('bad_request', 'categoryId must be a category id or null');
}

function parseCustomTitle(value: unknown): string | null {
    if (value === null)
        return null;

    if (typeof value !== 'string')
        throw new BadRequestError('bad_request', 'customTitle must be a string or null');

    const title = value.trim();

    if (title.length > MAX_CUSTOM_TITLE_LENGTH)
        throw new BadRequestError('bad_request', `customTitle must be at most ${MAX_CUSTOM_TITLE_LENGTH} characters`);

    return title || null;
}

function parseRemovedSubscription(entry: unknown): RemovedSubscription {
    const { id, feedId, customTitle, categoryId, readCutoff, createdAt, pinPosition } = (entry ?? {}) as Record<string, unknown>;
    const isValidCutoff = readCutoff === null || (typeof readCutoff === 'string' && isUtcTimestamp(readCutoff));
    const isValidCreatedAt = typeof createdAt === 'string' && isUtcTimestamp(createdAt);

    if (!isUuid(id) || !isUuid(feedId) || !isValidCutoff || !isValidCreatedAt)
        throw new BadRequestError('bad_request', 'Each subscription needs an id, a feedId, a readCutoff (a UTC time or null) and a createdAt (a UTC time)');

    return {
        id: id.toLowerCase(),
        feedId: feedId.toLowerCase(),
        customTitle: parseCustomTitle(customTitle),
        categoryId: parseCategoryId(categoryId)?.toLowerCase() ?? null,
        readCutoff,
        createdAt,
        pinPosition: parsePinPosition(pinPosition),
    };
}
