import type { Response } from 'express';
import type { HealthResponse } from '@frontpage/shared';
import { checkDatabase } from '../../db';
import type { ApiRequest } from '../../types/api-request';

// GET /api/health is public, so a database error is logged here and never sent: it can name hosts and roles.
export async function healthController(_req: ApiRequest, res: Response<HealthResponse>) {
    const database = await checkDatabase();

    if (database.error)
        console.error('Health check: database error:', database.error);

    res.json({ api: 'ok', database: database.status });
}
