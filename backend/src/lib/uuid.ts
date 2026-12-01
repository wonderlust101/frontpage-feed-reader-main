// Checks ids from URLs and request bodies before they reach Postgres, which would reject a malformed uuid with an error (a 500).

import type { ApiErrorCode } from '@frontpage/shared';
import { BadRequestError, NotFoundError } from '../errors';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Any case, e.g. "0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b".
export function isUuid(value: unknown): value is string {
    return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function requireUuid(value: string, code: ApiErrorCode, message: string): string {
    if (!isUuid(value))
        throw new NotFoundError(code, message);

    return value;
}

// Lowercased (as Postgres returns them), distinct UUIDs; throws `bad_request` for anything else or a list outside min..max.
export function parseUuidList(value: unknown, name: string, max: number, min: number): string[] {
    if (!Array.isArray(value) || value.length < min || value.length > max || !value.every(isUuid))
        throw new BadRequestError('bad_request', `${name} must be a list of ${min} to ${max} ids`);

    const ids = value.map((id) => id.toLowerCase());

    if (new Set(ids).size !== ids.length)
        throw new BadRequestError('bad_request', `${name} lists an id twice`);

    return ids;
}
