import { BadRequestError } from '../../errors';

// Postgres's integer maximum.
const MAX_PIN_POSITION = 2 ** 31 - 1;

// A pin position inside an undo. null when missing: an undo made before pins existed (a tab left open across a deploy)
// still restores, just unpinned.
export function parsePinPosition(value: unknown): number | null {
    if (value === undefined || value === null)
        return null;

    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_PIN_POSITION)
        throw new BadRequestError('bad_request', 'pinPosition must be null or a whole number of 0 or more');

    return value;
}
