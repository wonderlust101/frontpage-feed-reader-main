/**
 * The request type every controller takes: route params typed, body and query `unknown` until parseInput has checked
 * them.
 *
 * @remarks Kept out of express.d.ts: skipLibCheck means mistakes in .d.ts files are never reported.
 */

import type { Request, Response } from 'express';

export type ApiRequest<Params = NoParams> = Request<Params, unknown, unknown, unknown>;

/** For routes without params (/, /order, …). */
export type NoParams = Record<string, never>;

/**
 * What a controller factory returns: a handler whose response body is typed (`void` for none) and whose request is an
 * ApiRequest. The body type comes first, as every handler has one and few have params.
 */
export type ApiHandler<ResBody, Params = NoParams> = (req: ApiRequest<Params>, res: Response<ResBody>) => Promise<void>;
