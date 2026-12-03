// HTTP in/out for /api/subscriptions: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { RemoveSubscriptionsResponse, RestoreSubscriptionsResponse, SubscriptionListResponse, SubscriptionResponse } from '@frontpage/shared';
import { moveSubscriptionsBody, removeSubscriptionsBody, subscribeBody, subscriptionUndoBody, updateSubscriptionBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { moveSubscriptions, removeSubscriptions, restoreSubscriptions } from './subscriptions.batch';
import { listSubscriptions, retrySubscription, subscribe, updateSubscription } from './subscriptions.service';
import { parseSubscriptionId } from './subscriptions.validation';

// GET /api/subscriptions: the reader's subscriptions with each feed's health.
export function listSubscriptionsController(db: Database): ApiHandler<SubscriptionListResponse> {
    return async (_req, res) => {
        const subscriptions = await listSubscriptions(db, currentUser(res).id);

        res.json({ subscriptions });
    };
}

// POST /api/subscriptions { url, categoryId? }: answers 201 with the new subscription and its URL in Location.
export function subscribeController(db: Database): ApiHandler<SubscriptionResponse> {
    return async (req, res) => {
        const input = parseInput(subscribeBody, req.body);
        const subscription = await subscribe(db, currentUser(res).id, input);

        res.status(201)
            .location(`${req.baseUrl}/${subscription.id}`)
            .json({ subscription });
    };
}

// PATCH /api/subscriptions/:id { customTitle?, categoryId? }: answers with the updated subscription.
export function updateSubscriptionController(db: Database): ApiHandler<SubscriptionResponse, { id: string }> {
    return async (req, res) => {
        const id = parseSubscriptionId(req.params.id);
        const changes = parseInput(updateSubscriptionBody, req.body);
        const subscription = await updateSubscription(db, currentUser(res).id, id, changes);

        res.json({ subscription });
    };
}

// PUT /api/subscriptions/category { ids, categoryId }: moves all of them or none; answers 204 with no body.
export function moveSubscriptionsController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const request = parseInput(moveSubscriptionsBody, req.body);

        await moveSubscriptions(db, currentUser(res).id, request);
        res.status(204).end();
    };
}

// POST /api/subscriptions/:id/retry: fetches a failing feed now and answers with the updated subscription, even if it still fails.
export function retrySubscriptionController(db: Database): ApiHandler<SubscriptionResponse, { id: string }> {
    return async (req, res) => {
        const subscription = await retrySubscription(db, currentUser(res).id, parseSubscriptionId(req.params.id));

        res.json({ subscription });
    };
}

// DELETE /api/subscriptions/:id: answers 204 with no body (POST /delete answers with an undo).
export function unsubscribeController(db: Database): ApiHandler<void, { id: string }> {
    return async (req, res) => {
        await removeSubscriptions(db, currentUser(res).id, [parseSubscriptionId(req.params.id)]);
        res.status(204).end();
    };
}

// POST /api/subscriptions/delete { ids }: removes all of them or none; answers with the `undo`.
export function removeSubscriptionsController(db: Database): ApiHandler<RemoveSubscriptionsResponse> {
    return async (req, res) => {
        const { ids } = parseInput(removeSubscriptionsBody, req.body);
        const result = await removeSubscriptions(db, currentUser(res).id, ids);

        res.json(result);
    };
}

// POST /api/subscriptions/restore: a remove's `undo` sent back unchanged. 200 with the subscriptions back and the ones
// that couldn't come back, even when some failed.
export function restoreSubscriptionsController(db: Database): ApiHandler<RestoreSubscriptionsResponse> {
    return async (req, res) => {
        const undo = parseInput(subscriptionUndoBody, req.body);
        const result = await restoreSubscriptions(db, currentUser(res).id, undo);

        res.json(result);
    };
}
