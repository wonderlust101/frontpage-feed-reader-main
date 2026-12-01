// The one toast: the newest replaces the last, an error never takes an Undo away, and a toast that comes back keeps the
// time it had left.

import { describe, expect, test } from 'bun:test';
import { closeToast, hasToast, NO_TOASTS, pushToast, waitingUndo, withdrawToast, type ToastMessage } from '../../../src/components/app-shell/toast-queue';

const NOW = 1_000_000;

function undo() {}

function done(id: number, extra: Partial<ToastMessage> = {}): ToastMessage {
    return { id, tone: 'done', lead: 'Deleted', message: 'Design.', onUndo: undo, group: 'deleted', expiresAt: NOW + 10_000, ...extra };
}

function error(id: number): ToastMessage {
    return { id, tone: 'error', lead: 'Not saved.', message: 'Design is still Coral.' };
}

describe('pushToast', () => {
    test('the newest done toast replaces the one before, and drops one waiting behind an error', () => {
        const waiting = pushToast(pushToast(NO_TOASTS, done(1)), error(2));

        expect(pushToast(waiting, done(3, { group: 'unsubscribed' }))).toEqual({ shown: done(3, { group: 'unsubscribed' }), queued: null });
    });

    test('an error arriving while an Undo still works shows alone; the undoable toast waits', () => {
        expect(pushToast(pushToast(NO_TOASTS, done(1)), error(2))).toEqual({ shown: error(2), queued: done(1) });
    });

    test('a second error keeps the same toast waiting', () => {
        const queue = pushToast(pushToast(pushToast(NO_TOASTS, done(1)), error(2)), error(3));

        expect(queue).toEqual({ shown: error(3), queued: done(1) });
    });

    test('an error over a toast without Undo waits for nothing', () => {
        const queue = pushToast(pushToast(NO_TOASTS, done(1, { onUndo: undefined })), error(2));

        expect(queue.queued).toBeNull();
    });
});

describe('closeToast', () => {
    test('closing an error brings the waiting toast back, under a new id, with the time it had left', () => {
        const queue = pushToast(pushToast(NO_TOASTS, done(1)), error(2));

        expect(closeToast(queue, NOW + 4_000, 3)).toEqual({ shown: { ...done(1), id: 3, windowMs: 6_000 }, queued: null });
    });

    test('a waiting toast whose time ran out stays gone', () => {
        const queue = pushToast(pushToast(NO_TOASTS, done(1)), error(2));

        expect(closeToast(queue, NOW + 10_001, 3)).toEqual(NO_TOASTS);
    });

    test('closing a done toast leaves nothing', () => {
        expect(closeToast(pushToast(NO_TOASTS, done(1)), NOW, 2).shown).toBeNull();
    });
});

describe('hasToast and withdrawToast', () => {
    test('a group counts while shown or waiting behind an error', () => {
        const shown = pushToast(NO_TOASTS, done(1));
        const waiting = pushToast(shown, error(2));

        expect([hasToast(shown, 'deleted'), hasToast(waiting, 'deleted'), hasToast(waiting, 'unsubscribed')]).toEqual([true, true, false]);
    });

    test('withdrawing a waiting toast leaves the error on screen', () => {
        const waiting = pushToast(pushToast(NO_TOASTS, done(1)), error(2));

        expect(withdrawToast(waiting, 'deleted')).toEqual({ shown: error(2), queued: null });
        expect(withdrawToast(pushToast(NO_TOASTS, done(1)), 'deleted')).toEqual(NO_TOASTS);
    });
});

describe('waitingUndo', () => {
    test('reaches the waiting Undo until its time runs out, and never past an Undo on screen', () => {
        const waiting = pushToast(pushToast(NO_TOASTS, done(1)), error(2));

        expect(waitingUndo(waiting, NOW)).toBe(undo);
        expect(waitingUndo(waiting, NOW + 10_001)).toBeNull();
        expect(waitingUndo(pushToast(NO_TOASTS, done(1)), NOW)).toBeNull();
    });
});
