// Pins arrive as { type, id } pairs: a category id, or a feed by the reader's subscription id. Ids are lowercased, as
// Postgres returns them, so lists compare cleanly.

import { MAX_PINS, type PinTarget, type PinsRequest } from '@frontpage/shared';
import { requireJsonObject } from '../../lib/request-body';
import { isUuid } from '../../lib/uuid';
import { BadRequestError } from '../../errors';

const PIN_TYPES: readonly PinTarget['type'][] = ['category', 'feed'];

// Postgres's integer maximum.
const MAX_PIN_POSITION = 2 ** 31 - 1;

// 1 to MAX_PINS distinct targets; throws `bad_request` otherwise.
export function parsePinsRequest(body: unknown): PinsRequest {
    const { pins } = requireJsonObject(body);

    if (!Array.isArray(pins) || pins.length === 0 || pins.length > MAX_PINS)
        throw new BadRequestError('bad_request', `pins must be a list of 1 to ${MAX_PINS} categories or feeds`);

    const targets = pins.map(parsePinTarget);

    if (new Set(targets.map((target) => `${target.type}:${target.id}`)).size !== targets.length)
        throw new BadRequestError('bad_request', 'pins lists a category or feed twice');

    return { pins: targets };
}

// A pin position inside an undo. null when missing: an undo made before pins existed (a tab left open across a deploy)
// still restores, just unpinned.
export function parsePinPosition(value: unknown): number | null {
    if (value === undefined || value === null)
        return null;

    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_PIN_POSITION)
        throw new BadRequestError('bad_request', 'pinPosition must be null or a whole number of 0 or more');

    return value;
}

function parsePinTarget(entry: unknown): PinTarget {
    const { type, id } = (entry ?? {}) as Record<string, unknown>;

    if (!isPinType(type) || !isUuid(id))
        throw new BadRequestError('bad_request', 'Each pin needs a type (category or feed) and an id');

    return { type, id: id.toLowerCase() };
}

function isPinType(value: unknown): value is PinTarget['type'] {
    return PIN_TYPES.some((pinType) => pinType === value);
}
