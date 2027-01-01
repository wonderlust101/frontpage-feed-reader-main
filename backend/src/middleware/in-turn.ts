import { createWorkLimiter } from '../lib/work-limiter';
import type { ApiHandler } from '../types/api-request';
import { currentUser } from './require-auth';

// A write holds one of the ten database connections while it waits for the reader's other writes, so two at a time leave the
// rest for everybody else. Undoing a move sends one per category, up to MAX_CATEGORIES (100), so many may wait here. Not for as
// long as the site waits (10 s): it would say a write failed that still went through.
const writes = createWorkLimiter({ maxActive: Infinity, maxPerVisitor: 2, maxWaiting: Infinity, maxWaitingPerVisitor: 200, maxWaitMs: 8_000 });

/**
 * A write's handler that waits its turn: a reader's writes run two at a time, and the rest wait before they take a database
 * connection. Goes around the controller, after requireAuth.
 *
 * @remarks Around the handler, not a middleware before it: a reader who leaves ends the response while the work goes on, and
 * the turn must last as long as the work. Not for a write that waits for an outside site, as it would hold up the others, nor
 * for signing a device out, which must work whatever else the account is doing.
 * @param handler - The controller's handler.
 * @returns The handler; past 200 waiting, or 8 seconds, it throws ServiceUnavailableError `busy` (503).
 */
export function inTurn<ResBody, Params>(handler: ApiHandler<ResBody, Params>): ApiHandler<ResBody, Params> {
    return (req, res) => writes.run(() => handler(req, res), { visitor: currentUser(res).id });
}
