// Request checks with Zod schemas (@frontpage/shared/requests, and the backend-only ones in each module): a failed check
// becomes the API's 400, and an id in the URL that can't exist becomes a 404.

import type { ApiErrorCode } from '@frontpage/shared';
import { uuid } from '@frontpage/shared/requests';
import type { z } from 'zod';
import { BadRequestError, NotFoundError } from '../errors';

// The checked value; throws `bad_request` naming the first bad field ("name: Too big: …"). Zod's issue list never
// reaches the client.
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
    const result = schema.safeParse(value);

    if (result.success)
        return result.data;

    // A failed check always has at least one issue.
    const issue = result.error.issues[0]!;
    const path = issue.path.map(String).join('.');

    throw new BadRequestError('bad_request', path ? `${path}: ${issue.message}` : issue.message);
}

// The id, lowercased; one that isn't a UUID is "not found" (404), the same answer as another reader's id.
export function requireId(value: string, code: ApiErrorCode, message: string): string {
    const result = uuid.safeParse(value);

    if (!result.success)
        throw new NotFoundError(code, message);

    return result.data;
}
