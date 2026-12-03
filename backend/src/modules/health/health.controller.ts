import type { HealthResponse } from '@frontpage/shared';
import { checkDatabase, type Database } from '../../db';
import type { ApiHandler } from '../../types/api-request';

/**
 * GET /api/health: whether the API and its database answer.
 *
 * @remarks Public, so a database error is logged here and never sent: it can name hosts and roles.
 * @param db - The database to check.
 * @returns The handler; it answers with `{ api: 'ok', database: 'connected' | 'error' }`.
 */
export function healthController(db: Database): ApiHandler<HealthResponse> {
    return async (_req, res) => {
        const database = await checkDatabase(db);

        if (database.error)
            console.error('Health check: database error:', database.error);

        res.json({ api: 'ok', database: database.status });
    };
}
