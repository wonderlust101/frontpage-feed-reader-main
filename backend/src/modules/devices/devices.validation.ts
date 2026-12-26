import { NotFoundError } from '../../errors';

// Better Auth's session ids aren't UUIDs, so lib/validation.ts's requireId doesn't fit them.
const SESSION_ID = /^[\w-]{1,64}$/;

/**
 * Checks a device id from the URL.
 *
 * @param value - The id as the URL has it.
 * @returns The id.
 * @throws {NotFoundError} `device_not_found` (404) when it can't be one: Postgres refuses some text (a zero byte), which
 * would otherwise be a 500.
 */
export function parseDeviceId(value: string): string {
    if (!SESSION_ID.test(value))
        throw new NotFoundError('device_not_found', 'Device not found');

    return value;
}
