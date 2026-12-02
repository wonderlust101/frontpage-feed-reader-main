// The Express app: global middleware, then module routes, then the 404 and error handlers (these must stay last).
// Auth goes before express.json(): Better Auth parses its own request bodies.

import express from 'express';
import cors from 'cors';
import { env } from './env';
import { errorHandler } from './middleware/error-handler';
import { notFoundHandler } from './middleware/not-found-handler';
import { authRouter } from './modules/auth/auth.routes';
import { categoriesRouter } from './modules/categories/categories.routes';
import { healthRouter } from './modules/health/health.routes';
import { feedsRouter } from './modules/feeds/feeds.routes';
import { itemsRouter } from './modules/items/items.routes';
import { pinsRouter } from './modules/pins/pins.routes';
import { subscriptionsRouter } from './modules/subscriptions/subscriptions.routes';

const CORS_PREFLIGHT_CACHE_SECONDS = 2 * 60 * 60;
const FEED_RESTORE_PATH = '/api/subscriptions/restore';
const FEED_RESTORE_BODY_LIMIT = '1mb';

export const app = express();

app.set('trust proxy', 1);

// The site calls the API from another origin, so browsers may cache the CORS preflight for 2 hours (Chrome's cap).
// Cross-origin pages can only read exposed headers, and X-Retry-After is how long a rate-limited form must wait.
app.use(
    cors({
        origin: env.WEB_ORIGINS,
        credentials: true,
        maxAge: CORS_PREFLIGHT_CACHE_SECONDS,
        exposedHeaders: ['X-Retry-After'],
    }),
);
app.use(authRouter);
// The undo for removing MAX_UNDO_ENTRIES feeds can reach about half a megabyte, and it comes back to this one route; every
// other route keeps the default 100 KB, since the body is read before sign-in is checked. It goes first: the app-wide
// parser below skips a body that has already been read.
app.use(FEED_RESTORE_PATH, express.json({ strict: false, limit: FEED_RESTORE_BODY_LIMIT }));
// strict: false parses `null` and other bare values too, so a signed-out request still gets its 401 before any 400;
// every route that reads a body checks its shape with parseInput (lib/validation.ts).
app.use(express.json({ strict: false }));

app.use('/api/health', healthRouter);
app.use('/api/fetch', feedsRouter);
app.use('/api/subscriptions', subscriptionsRouter);
app.use('/api/items', itemsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/pins', pinsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
