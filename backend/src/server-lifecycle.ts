import { logger } from './config/logger';
import { describeError } from './lib/error-code';

interface ClosableServer {
    close: (done: () => void) => unknown;
}

interface Closers {
    /** Called at once, so the refresh claims nothing new; resolves when the burst in progress has finished. */
    stopScheduler?: () => Promise<void>;
    closeDatabase: () => Promise<void>;
}

/**
 * Shuts the server down gracefully: stops the background refresh and stops taking requests at once, closes the database
 * once both have finished, then exits.
 *
 * @param server - The HTTP server; it finishes the requests in progress before it closes.
 * @param closers - What else to stop: the feed refresh (when it runs) and the database.
 * @param exit - Ends the process with a code; tests pass one that records it.
 * @returns Once it has called `exit`. Never rejects: a failed close is logged and exits with 1, so the process can't hang
 * on an unhandled rejection.
 */
export async function shutdown(server: ClosableServer, { stopScheduler, closeDatabase }: Closers, exit: (code: number) => void = process.exit): Promise<void> {
    const serverClosed = new Promise<void>((resolve) => {
        server.close(() => resolve());
    });

    try {
        await Promise.all([serverClosed, stopScheduler?.()]);
        await closeDatabase();
        exit(0);
    } catch (err) {
        logger.error({ error: describeError(err) }, 'Shutdown failed');
        exit(1);
    }
}
