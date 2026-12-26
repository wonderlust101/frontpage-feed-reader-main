// The rules for holding a row that has filled the screen: long enough to see what it does, and never against someone who
// keeps scrolling or turns back.

export const HOLD_MS = 1300;
// Scrolling this far goes straight past.
export const PUSH_PX = 2600;

interface HeldRow {
    // How much of its room has been scrolled through, and how much there is.
    used: number;
    room: number;
    heldFor: number;
}

// 'let-go': the next scroll moves on. 'take-back': the room is no use any more.
export type CatchMove = 'wait' | 'hold' | 'let-go' | 'take-back';

export function nextMove({ used, room, heldFor }: HeldRow, isGoingUp: boolean): CatchMove {
    if (used <= 0)
        return 'wait';

    if (isGoingUp || used >= room)
        return 'take-back';

    return heldFor < HOLD_MS ? 'hold' : 'let-go';
}
