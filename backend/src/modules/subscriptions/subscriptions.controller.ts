// HTTP in/out for /api/subscriptions: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Request, Response } from 'express';
import type { RemoveSubscriptionsResponse, RestoreSubscriptionsResponse, SubscriptionListResponse, SubscriptionResponse } from '@frontpage/shared';
import { requireDatabase } from '../../db';
import { currentUser } from '../../middleware/require-auth';
import { moveSubscriptions, removeSubscriptions, restoreSubscriptions } from './subscriptions.batch';
import { listSubscriptions, retrySubscription, subscribe, updateSubscription } from './subscriptions.service';
import {
    parseMoveSubscriptionsRequest,
    parseRemoveSubscriptionsRequest,
    parseSubscribeRequest,
    parseSubscriptionId,
    parseSubscriptionUndo,
    parseUpdateSubscriptionRequest,
} from './subscriptions.validation';

// GET /api/subscriptions: the reader's subscriptions with each feed's health.
export async function listSubscriptionsController(_req: Request, res: Response) {
    const subscriptions = await listSubscriptions(requireDatabase(), currentUser(res).id);

    res.json({ subscriptions } satisfies SubscriptionListResponse);
}

// POST /api/subscriptions { url, categoryId? }: answers 201 with the new subscription and its URL in Location.
export async function subscribeController(req: Request, res: Response) {
    const input = parseSubscribeRequest(req.body);
    const subscription = await subscribe(requireDatabase(), currentUser(res).id, input);

    res.status(201)
        .location(`${req.baseUrl}/${subscription.id}`)
        .json({ subscription } satisfies SubscriptionResponse);
}

// PATCH /api/subscriptions/:id { customTitle?, categoryId? }: answers with the updated subscription.
export async function updateSubscriptionController(req: Request<{ id: string }>, res: Response) {
    const id = parseSubscriptionId(req.params.id);
    const changes = parseUpdateSubscriptionRequest(req.body);
    const subscription = await updateSubscription(requireDatabase(), currentUser(res).id, id, changes);

    res.json({ subscription } satisfies SubscriptionResponse);
}

// PUT /api/subscriptions/category { ids, categoryId }: moves all of them or none; answers 204 with no body.
export async function moveSubscriptionsController(req: Request, res: Response) {
    const request = parseMoveSubscriptionsRequest(req.body);

    await moveSubscriptions(requireDatabase(), currentUser(res).id, request);
    res.status(204).end();
}

// POST /api/subscriptions/:id/retry: fetches a failing feed now and answers with the updated subscription, even if it still fails.
export async function retrySubscriptionController(req: Request<{ id: string }>, res: Response) {
    const subscription = await retrySubscription(requireDatabase(), currentUser(res).id, parseSubscriptionId(req.params.id));

    res.json({ subscription } satisfies SubscriptionResponse);
}

// DELETE /api/subscriptions/:id: answers 204 with no body (POST /delete answers with an undo).
export async function unsubscribeController(req: Request<{ id: string }>, res: Response) {
    await removeSubscriptions(requireDatabase(), currentUser(res).id, [parseSubscriptionId(req.params.id).toLowerCase()]);
    res.status(204).end();
}

// POST /api/subscriptions/delete { ids }: removes all of them or none; answers with the `undo`.
export async function removeSubscriptionsController(req: Request, res: Response) {
    const { ids } = parseRemoveSubscriptionsRequest(req.body);
    const result = await removeSubscriptions(requireDatabase(), currentUser(res).id, ids);

    res.json(result satisfies RemoveSubscriptionsResponse);
}

// POST /api/subscriptions/restore: a remove's `undo` sent back unchanged. 200 with the subscriptions back and the ones
// that couldn't come back, even when some failed.
export async function restoreSubscriptionsController(req: Request, res: Response) {
    const undo = parseSubscriptionUndo(req.body);
    const result = await restoreSubscriptions(requireDatabase(), currentUser(res).id, undo);

    res.json(result satisfies RestoreSubscriptionsResponse);
}
