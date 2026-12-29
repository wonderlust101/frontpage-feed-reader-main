// The composition root: the database, auth and app are created here, once; everything else receives what it needs.

import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { checkDatabase, createDatabase } from './db';
import { createAuth } from './modules/auth/auth.service';
import { startFeedScheduler, type FeedScheduler } from './modules/feeds/feeds.scheduler';
import { exitOnCrash, shutdown } from './server-lifecycle';

const SHUTDOWN_TIMEOUT_MS = 10_000;

// The slowest query takes well under a second; Neon may take a few to wake up.
const QUERY_TIMEOUT_MS = 30_000;

// First, so even a crash during start-up is logged described instead of printed whole.
process.on('uncaughtException', (err) => exitOnCrash(err));
process.on('unhandledRejection', (reason) => exitOnCrash(reason));

if (!env.DATABASE_URL) {
    logger.error('DATABASE_URL is required: set it in backend/.env, or run the stack with docker compose');
    process.exit(1);
}

const { db, close: closeDatabase } = createDatabase(env.DATABASE_URL, { queryTimeoutMs: QUERY_TIMEOUT_MS });
const app = createApp({ db, auth: createAuth(db) });

const server = app.listen(env.PORT, async (err) => {
    // Express calls this with the error too, e.g. for a port that is taken.
    if (err) {
        exitOnCrash(err);

        return;
    }

    logger.info({ port: env.PORT }, 'API listening');

    // checkDatabase never throws: a failed check is reported as its status.
    const { status, error } = await checkDatabase(db);

    logger.info({ status, ...(error && { error }) }, 'Database checked');
});

let scheduler: FeedScheduler | undefined;

if (env.FEED_REFRESH_ENABLED) {
    scheduler = startFeedScheduler(db);
    logger.info({ tickMinutes: env.FEED_REFRESH_TICK_MINUTES }, 'Feed refresh on');
} else {
    logger.info('Feed refresh off (FEED_REFRESH_ENABLED is not true)');
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
        logger.info({ signal }, 'Shutting down');

        void shutdown(server, { stopScheduler: scheduler?.stop, closeDatabase });

        setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    });
}
