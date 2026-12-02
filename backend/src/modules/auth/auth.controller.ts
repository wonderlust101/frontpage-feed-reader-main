// HTTP in/out for /api/auth/*: hands every request to Better Auth (sign-up, sign-in, sign-out, get-session, password reset).

import type { Response } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { ServiceUnavailableError } from '../../errors';
import type { ApiRequest } from '../../types/api-request';
import { auth } from './auth.service';

const betterAuthHandler = auth ? toNodeHandler(auth) : null;

// ALL /api/auth/*: Better Auth writes the response itself; throws `database_unavailable` (503) when the API runs without a database.
export async function authController(req: ApiRequest, res: Response<void>) {
    if (!betterAuthHandler)
        throw new ServiceUnavailableError('database_unavailable', 'Accounts are unavailable: the API has no database');

    await betterAuthHandler(req, res);
}
