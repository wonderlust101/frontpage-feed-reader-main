import type {
    FollowCatalogueResponse,
    RemoveSubscriptionsResponse,
    RestoreSubscriptionsResponse,
    SetLayoutsResponse,
    SubscribeResponse,
    SubscriptionListResponse,
    SubscriptionResponse,
} from '@frontpage/shared';
import { followCatalogueBody, moveSubscriptionsBody, removeSubscriptionsBody, setLayoutsBody, subscribeBody, subscriptionUndoBody, updateSubscriptionBody } from '@frontpage/shared/requests';
import { env } from '../../config/env';
import type { Database } from '../../db';
import { GatewayTimeoutError, HttpError } from '../../errors';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { moveSubscriptions, removeSubscriptions, restoreSubscriptions, setLayouts } from './subscriptions.batch';
import { followCatalogueFeeds } from './subscriptions.catalogue';
import { listSubscriptions, retrySubscription, subscribe, updateSubscription } from './subscriptions.service';
import { parseSubscriptionId } from './subscriptions.validation';

// One subscribe may fetch a page, then its feed or up to four usual feed addresses; past this it gives up.
const SUBSCRIBE_DEADLINE_MS = env.FEED_FETCH_TIMEOUT_MS * 3;

/**
 * GET /api/subscriptions: the reader's subscriptions.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with each subscription with its feed's health.
 */
export function listSubscriptionsController(db: Database): ApiHandler<SubscriptionListResponse> {
    return async (_req, res) => {
        const subscriptions = await listSubscriptions(db, currentUser(res).id);

        res.json({ subscriptions });
    };
}

/**
 * POST /api/subscriptions { url, categoryId? }: subscribes the reader to a feed, or to the feed a web page links to.
 *
 * @remarks A reader who cancels closes the request: the fetch stops and nothing is saved or sent. The whole search (a page,
 * its feed, or its usual feed addresses) has SUBSCRIBE_DEADLINE_MS, then answers 504 `timeout`.
 * @param db - Database to read and write.
 * @returns The handler; it answers with 201, the new subscription and the page its feed was found on (no Location:
 * there's no GET for one subscription); the feed's error when it can't be fetched; 409 when already followed or at the
 * limit.
 */
export function subscribeController(db: Database): ApiHandler<SubscribeResponse> {
    return async (req, res) => {
        const input = parseInput(subscribeBody, req.body);
        const cancel = new AbortController();
        const deadline = AbortSignal.timeout(SUBSCRIBE_DEADLINE_MS);

        res.on('close', () => {
            if (!res.writableEnded)
                cancel.abort();
        });

        try {
            res.status(201).json(await subscribe(db, currentUser(res).id, input, new Date(), AbortSignal.any([cancel.signal, deadline])));
        } catch (err) {
            // The reader left: there's no one to answer.
            if (cancel.signal.aborted)
                return;

            throw deadline.aborted && !(err instanceof HttpError) ? new GatewayTimeoutError('timeout', 'Finding the feed took too long') : err;
        }
    };
}

/**
 * POST /api/subscriptions/catalogue { feedIds }: follows all of these catalogue feeds or none, without fetching any.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 200 (a repeat is fine), the subscriptions in the order asked and the ids of the
 * categories made for them.
 */
export function followCatalogueController(db: Database): ApiHandler<FollowCatalogueResponse> {
    return async (req, res) => {
        const request = parseInput(followCatalogueBody, req.body);

        res.json(await followCatalogueFeeds(db, currentUser(res).id, request));
    };
}

/**
 * PATCH /api/subscriptions/:id { customTitle?, categoryId? }: renames or moves one subscription.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the updated subscription.
 */
export function updateSubscriptionController(db: Database): ApiHandler<SubscriptionResponse, { id: string }> {
    return async (req, res) => {
        const id = parseSubscriptionId(req.params.id);
        const changes = parseInput(updateSubscriptionBody, req.body);
        const subscription = await updateSubscription(db, currentUser(res).id, id, changes);

        res.json({ subscription });
    };
}

/**
 * PUT /api/subscriptions/category { ids, categoryId }: moves all of them or none.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 204 and no body.
 */
export function moveSubscriptionsController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const request = parseInput(moveSubscriptionsBody, req.body);

        await moveSubscriptions(db, currentUser(res).id, request);
        res.status(204).end();
    };
}

/**
 * PUT /api/subscriptions/layout { ids, layout }: sets the layout of all of them, skipping any the reader no longer follows.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the ids it changed.
 */
export function setLayoutsController(db: Database): ApiHandler<SetLayoutsResponse> {
    return async (req, res) => {
        res.json(await setLayouts(db, currentUser(res).id, parseInput(setLayoutsBody, req.body)));
    };
}

/**
 * POST /api/subscriptions/:id/retry: fetches a failing feed now.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the updated subscription, even when the feed still fails; 429 when
 * its host is busy.
 */
export function retrySubscriptionController(db: Database): ApiHandler<SubscriptionResponse, { id: string }> {
    return async (req, res) => {
        const subscription = await retrySubscription(db, currentUser(res).id, parseSubscriptionId(req.params.id));

        res.json({ subscription });
    };
}

/**
 * POST /api/subscriptions/delete { ids, emptyCategoryIds? }: removes all of them or none, then the named categories left
 * empty.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the `undo`.
 */
export function removeSubscriptionsController(db: Database): ApiHandler<RemoveSubscriptionsResponse> {
    return async (req, res) => {
        const { ids, emptyCategoryIds } = parseInput(removeSubscriptionsBody, req.body);
        const result = await removeSubscriptions(db, currentUser(res).id, ids, emptyCategoryIds);

        res.json(result);
    };
}

/**
 * POST /api/subscriptions/restore: puts back what a remove deleted; the client sends the remove's `undo`
 * back unchanged.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 200, the subscriptions back and the ones that couldn't come back, even
 * when some failed.
 */
export function restoreSubscriptionsController(db: Database): ApiHandler<RestoreSubscriptionsResponse> {
    return async (req, res) => {
        const undo = parseInput(subscriptionUndoBody, req.body);
        const result = await restoreSubscriptions(db, currentUser(res).id, undo);

        res.json(result);
    };
}
