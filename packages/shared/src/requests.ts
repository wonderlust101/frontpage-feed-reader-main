// Request bodies as Zod schemas, with their types inferred from them. index.ts re-exports the types only, so the browser
// never loads Zod. A schema may trim, lowercase or default a value, but never change its type.

import { z } from 'zod';
import { MAX_PINS } from './api';

// A pinned category, or a pinned feed by the reader's subscription id.
export type PinTarget = z.infer<typeof pinTarget>;

export type PinsRequest = z.infer<typeof pinsBody>;

// Postgres's integer maximum.
const MAX_PIN_POSITION = 2 ** 31 - 1;

// Lowercased, as Postgres returns them, so ids compare cleanly in lists and sets.
export const uuid = z.guid({ error: 'Invalid id' }).toLowerCase();

// A pin position inside an undo. null when missing: an undo made before pins existed (a tab left open across a deploy)
// still restores, just unpinned.
export const pinPosition = z.int().min(0).max(MAX_PIN_POSITION).nullable().default(null);

const pinTarget = z.object({ type: z.enum(['category', 'feed']), id: uuid });

// POST /api/pins (pin, after the last pin), POST /api/pins/delete (unpin) and PUT /api/pins/order (every pinned
// target, in the new order).
export const pinsBody = requestBody({
    pins: z
        .array(pinTarget)
        .min(1)
        .max(MAX_PINS)
        .refine((pins) => isDistinct(pins.map((pin) => `${pin.type}:${pin.id}`)), 'lists a category or feed twice'),
});

// A JSON object with these fields; anything else in it is dropped.
function requestBody<T extends z.ZodRawShape>(shape: T) {
    return z.object(shape, { error: 'The request body must be a JSON object' });
}

function isDistinct(values: readonly unknown[]): boolean {
    return new Set(values).size === values.length;
}
