// The composition root: builds the database, auth and app once, starts listening and the background feed refresh, and
// shuts them down gracefully. Everything else receives what it needs from here.

import { createApp } from './app';
import { env } from './config/env';
import { checkDatabase, createDatabase } from './db';
import { createAuth } from './modules/auth/auth.service';
import { startFeedScheduler, type FeedScheduler } from './modules/feeds/feeds.scheduler';
import { shutdown } from './server-lifecycle';

const SHUTDOWN_TIMEOUT_MS = 10_000;

if (!env.DATABASE_URL) {
    console.error('DATABASE_URL is required: set it in backend/.env, or run the stack with docker compose');
    process.exit(1);
}

const { db, close: closeDatabase } = createDatabase(env.DATABASE_URL);
const app = createApp({ db, auth: createAuth(db) });

const server = app.listen(env.PORT, async () => {
    console.log(`API listening on port ${env.PORT}`);

    // checkDatabase never throws: a failed check is reported as its status.
    const { status, error } = await checkDatabase(db);
    const detail = error ? ` (${error})` : '';

    console.log(`Database: ${status}${detail}`);
});

let scheduler: FeedScheduler | undefined;

if (env.FEED_REFRESH_ENABLED) {
    scheduler = startFeedScheduler(db);
    console.log(`Feed refresh: every ${env.FEED_REFRESH_TICK_MINUTES} min`);
} else {
    console.log('Feed refresh: off (FEED_REFRESH_ENABLED is not true)');
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
        console.log(`${signal} received, shutting down`);

        void shutdown(server, { stopScheduler: scheduler?.stop, closeDatabase });

        setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    });
}
