// When a row that has filled the screen stays put, and when it lets go.

import { describe, expect, test } from 'bun:test';
import { HOLD_MS, nextMove, PUSH_PX } from '../../../../src/app/(marketing)/_lib/row-catch';

const held = { used: 300, room: PUSH_PX, heldFor: 200 };

describe('nextMove', () => {
    test('waits for a row that hasn’t come to the top', () => {
        expect(nextMove({ ...held, used: 0, heldFor: 0 }, false)).toBe('wait');
    });

    test('holds it for a moment, then lets go', () => {
        expect(nextMove({ ...held, heldFor: HOLD_MS - 1 }, false)).toBe('hold');
        expect(nextMove({ ...held, heldFor: HOLD_MS }, false)).toBe('let-go');
    });

    test('lets someone who keeps scrolling straight past', () => {
        expect(nextMove({ ...held, used: PUSH_PX }, false)).toBe('take-back');
    });

    test('never holds anyone on the way up', () => {
        expect(nextMove({ ...held, heldFor: 10 }, true)).toBe('take-back');
    });
});
