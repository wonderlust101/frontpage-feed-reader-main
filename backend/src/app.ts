import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { Database } from './db';
import { env } from './config/env';
import { errorHandler } from './middleware/error-handler';
import { notFoundHandler } from './middleware/not-found-handler';
import { requestLogger } from './middleware/request-logger';
import { createRequireAuth } from './middleware/require-auth';
import { authRouter } from './modules/auth/auth.routes';
import type { Auth } from './modules/auth/auth.service';
import { categoriesRouter } from './modules/categories/categories.routes';
import { preferencesRouter } from './modules/preferences/preferences.routes';
import { healthRouter } from './modules/health/health.routes';
import { imagesRouter } from './modules/images/images.routes';
import { devicesRouter } from './modules/devices/devices.routes';
import { emailUndoRouter } from './modules/email-undo/email-undo.routes';
import { itemsRouter } from './modules/items/items.routes';
import { guestRouter } from './modules/guest/guest.routes';
import { pinsRouter } from './modules/pins/pins.routes';
import { subscriptionsRouter } from './modules/subscriptions/subscriptions.routes';

export interface AppDeps {
    db: Database;
    auth: Auth;
}

const CORS_PREFLIGHT_CACHE_SECONDS = 2 * 60 * 60;
const FEED_RESTORE_PATH = '/api/subscriptions/restore';
const FEED_RESTORE_BODY_LIMIT = '1mb';
const CATEGORY_RESTORE_PATH = '/api/categories/restore';
const CATEGORY_RESTORE_BODY_LIMIT = '200kb';

/**
 * Builds the Express app: the request logger, security headers and CORS, Better Auth, the body parsers, the module routers, then the 404
 * and error handlers.
 *
 * @remarks The order matters: Better Auth goes before `express.json()`, since it parses its own bodies, and the 404 and
 * error handlers must stay last. server.ts builds one app with the server's database and auth; tests build their own
 * on PGlite.
 * @param deps - The database and Better Auth instance every router uses.
 * @returns The app, ready to listen.
 */
export function createApp({ db, auth }: AppDeps): Express {
    const app = express();
    const requireAuth = createRequireAuth(auth);

    app.set('trust proxy', 1);

    // First, so every request (Better Auth's too) gets an id and one access line.
    app.use(requestLogger);

    // Standard browser protections (nosniff, HSTS, no framing). The site is another origin on the same site, so a
    // same-site resource policy keeps its loads working; its fetch calls are governed by CORS below.
    app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));

    // The site calls the API from another origin, so browsers may cache the CORS preflight for 2 hours (Chrome's cap).
    // Cross-origin pages can only read exposed headers; Retry-After (standard) and X-Retry-After (what Better Auth sends)
    // say how long a rate-limited form must wait.
    app.use(
        cors({
            origin: env.WEB_ORIGINS,
            credentials: true,
            maxAge: CORS_PREFLIGHT_CACHE_SECONDS,
            exposedHeaders: ['Retry-After', 'X-Retry-After'],
        }),
    );
    app.use(authRouter(auth, requireAuth));
    // The undo for removing MAX_UNDO_ENTRIES feeds can reach about half a megabyte, and the one for deleting every category of
    // MAX_SUBSCRIPTIONS feeds about 150 KB. Each comes back to one route; every other keeps the default 100 KB, since the body is
    // read before sign-in is checked. They go first: the app-wide parser below skips a body that has already been read.
    app.use(FEED_RESTORE_PATH, express.json({ strict: false, limit: FEED_RESTORE_BODY_LIMIT }));
    app.use(CATEGORY_RESTORE_PATH, express.json({ strict: false, limit: CATEGORY_RESTORE_BODY_LIMIT }));
    // strict: false parses `null` and other bare values too, so a signed-out request still gets its 401 before any 400;
    // every route that reads a body checks its shape with parseInput (lib/validation.ts).
    app.use(express.json({ strict: false }));

    app.use('/api/health', healthRouter(db));
    app.use('/api/subscriptions', subscriptionsRouter(db, requireAuth));
    app.use('/api/items', itemsRouter(db, requireAuth));
    app.use('/api/guest', guestRouter(db));
    app.use('/api/categories', categoriesRouter(db, requireAuth));
    app.use('/api/preferences', preferencesRouter(db, requireAuth));
    app.use('/api/pins', pinsRouter(db, requireAuth));
    app.use('/api/devices', devicesRouter(db, requireAuth));
    app.use('/api/email-undo', emailUndoRouter(db));
    app.use('/api/images', imagesRouter(db));

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}
