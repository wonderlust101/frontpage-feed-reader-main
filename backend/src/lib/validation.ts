import type { ApiErrorCode } from '@frontpage/shared';
import { uuid } from '@frontpage/shared/requests';
import type { z } from 'zod';
import { BadRequestError, NotFoundError } from '../errors';

// A record's own 404 code (category_not_found, item_not_found…); the generic not_found is kept for unknown routes.
type RecordNotFoundCode = Extract<ApiErrorCode, `${string}_not_found`>;

/**
 * Checks request input (a body or a query string) against its Zod schema: the request schemas in
 * `@frontpage/shared/requests`, or a module's own.
 *
 * @param schema - The schema the input must match.
 * @param value - `req.body` or `req.query`, unchecked.
 * @returns The checked value, as the schema outputs it (trimmed, lowercased, defaulted).
 * @throws {BadRequestError} `bad_request` (400) naming the first bad field, e.g. "name: Too big: …". Zod's issue list
 * never reaches the client.
 */
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
    const result = schema.safeParse(value);

    if (result.success)
        return result.data;

    // A failed check always has at least one issue.
    const issue = result.error.issues[0]!;
    const path = issue.path.map(String).join('.');

    throw new BadRequestError('bad_request', path ? `${path}: ${issue.message}` : issue.message);
}

/**
 * Checks an id from the URL.
 *
 * @param value - The id as the URL has it.
 * @param code - The not-found code for this kind of record, e.g. `category_not_found` (never the generic `not_found`).
 * @param message - The not-found message.
 * @returns The id, lowercased.
 * @throws {NotFoundError} With `code` (404) when it isn't a UUID: the same answer as for another reader's id, so ids
 * can't be probed.
 */
export function requireId(value: string, code: RecordNotFoundCode, message: string): string {
    const result = uuid.safeParse(value);

    if (!result.success)
        throw new NotFoundError(code, message);

    return result.data;
}
