import type { HealthResponse } from '@frontpage/shared';
import { checkDatabase, type Database } from '../../db';
import type { ApiHandler } from '../../types/api-request';

// GET /api/health is public, so a database error is logged here and never sent: it can name hosts and roles.
export function healthController(db: Database): ApiHandler<HealthResponse> {
    return async (_req, res) => {
        const database = await checkDatabase(db);

        if (database.error)
            console.error('Health check: database error:', database.error);

        res.json({ api: 'ok', database: database.status });
    };
}
