// The request type every controller takes: route params typed, body and query `unknown` until parseInput has checked
// them. Not in express.d.ts: skipLibCheck means mistakes in .d.ts files are never reported.

import type { Request } from 'express';

export type ApiRequest<Params = NoParams> = Request<Params, unknown, unknown, unknown>;

// For routes without params (/, /order, …).
export type NoParams = Record<string, never>;
