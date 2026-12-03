import type { RequestHandler } from 'express';
import { NotFoundError } from '../errors';

/**
 * Passes a request no route matched to errorHandler as a 404, so it gets the standard error body, not Express's HTML
 * page.
 *
 * @param _req - The request (unused).
 * @param _res - The response (unused).
 * @param next - Hands the 404 to errorHandler.
 */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
    next(new NotFoundError('not_found', 'Not found'));
};
