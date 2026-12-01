// /api/subscriptions: a signed-in reader's feeds. Every route needs a session; the routes that fetch a feed are also limited
// per reader: subscribing to 30 calls per 10 minutes, retrying a failing feed to 10. Fixed paths (/category, /delete,
// /restore) are registered before /:id, or Express would read them as a subscription id.

import { Router } from 'express';
import { perUserRateLimit } from '../../middleware/rate-limit';
import { requireAuth } from '../../middleware/require-auth';
import {
    listSubscriptionsController,
    moveSubscriptionsController,
    removeSubscriptionsController,
    restoreSubscriptionsController,
    retrySubscriptionController,
    subscribeController,
    unsubscribeController,
    updateSubscriptionController,
} from './subscriptions.controller';

const subscribeRateLimit = perUserRateLimit({
    limit: 30,
    windowMs: 10 * 60 * 1000,
    message: 'Too many feeds added at once. Try again in a few minutes.',
});

const retryRateLimit = perUserRateLimit({
    limit: 10,
    windowMs: 10 * 60 * 1000,
    message: 'Too many retries at once. Try again in a few minutes.',
});

export const subscriptionsRouter = Router();

subscriptionsRouter.use(requireAuth);
subscriptionsRouter.get('/', listSubscriptionsController);
subscriptionsRouter.post('/', subscribeRateLimit, subscribeController);
subscriptionsRouter.put('/category', moveSubscriptionsController);
subscriptionsRouter.post('/delete', removeSubscriptionsController);
subscriptionsRouter.post('/restore', restoreSubscriptionsController);
subscriptionsRouter.patch('/:id', updateSubscriptionController);
subscriptionsRouter.delete('/:id', unsubscribeController);
subscriptionsRouter.post('/:id/retry', retryRateLimit, retrySubscriptionController);
