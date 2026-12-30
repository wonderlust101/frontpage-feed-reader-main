// The reader's one toast, as plain data: the newest replaces the one before. An error arriving while an Undo still works
// shows alone, and the undoable toast waits behind it until the error closes, so a failed save never takes the way back.

import type { Route } from 'next';
import type { IconName } from '@/components/ui/icon';

// How long a message shows. Deleting, unsubscribing and marking a whole list read keep their Undo longer: nothing else
// brings back what they take, and hearing the message alone takes about four seconds.
export const MESSAGE_WINDOW_MS = 4_000;
export const UNDO_WINDOW_MS = 10_000;

export interface ToastMessage {
    // A new id per toast remounts it, so its Undo timer starts again.
    id: number;
    tone: 'done' | 'error';
    icon?: IconName;
    // What happened, as the headline: "Deleted" or "Couldn't move".
    lead: string;
    // What it happened to. It takes one line, or two on a phone, cut by CSS alone: hover shows it whole, and it is read whole.
    name?: string;
    // Anything more to say, in full.
    message?: string;
    // The done tone's disc, as CSS, where Lemon would say success (a sign-out): the field's variable.
    disc?: string;
    onUndo?: () => void;
    onRetry?: () => void;
    // A way on, as a link (Sign in), built from the page the visitor is on when it shows, so it follows them as they move.
    action?: { label: string; href: (pathname: string) => Route };
    // Where focus goes when the toast is closed from inside it.
    refocus?: () => void;
    // Which story an undoable toast tells (e.g. deleted categories), so the next action of the same kind can join it.
    group?: string;
    // How long the toast shows (MESSAGE_WINDOW_MS when left out), or what was left of it when it comes back from behind an
    // error; and when that ends, which the store works out.
    windowMs?: number;
    expiresAt?: number;
}

export type NewToast = Omit<ToastMessage, 'id' | 'expiresAt'>;

export interface ToastQueue { shown: ToastMessage | null; queued: ToastMessage | null }

export const NO_TOASTS: ToastQueue = { shown: null, queued: null };

export function pushToast(queue: ToastQueue, next: ToastMessage): ToastQueue {
    if (next.tone === 'done')
        return { shown: next, queued: null };

    return { shown: next, queued: queue.shown?.onUndo ? queue.shown : queue.queued };
}

// Closing an error brings back the toast waiting behind it, under `nextId`, with the time it had left.
export function closeToast(queue: ToastQueue, now: number, nextId: number): ToastQueue {
    const { shown, queued } = queue;

    if (shown?.tone !== 'error' || !queued)
        return { shown: null, queued };

    const left = (queued.expiresAt ?? 0) - now;

    return { shown: left > 0 ? { ...queued, id: nextId, windowMs: left } : null, queued: null };
}

// Whether a toast of `group` is on screen or waiting behind an error.
export function hasToast(queue: ToastQueue, group: string): boolean {
    return queue.shown?.group === group || queue.queued?.group === group;
}

// Takes `group`'s toast away, shown or waiting, and brings nothing back: an error it was hiding behind stays.
export function withdrawToast(queue: ToastQueue, group: string): ToastQueue {
    return {
        shown: queue.shown?.group === group ? null : queue.shown,
        queued: queue.queued?.group === group ? null : queue.queued,
    };
}

// The toast whose Undo Ctrl/Cmd + Z reaches from behind an error: only while the error on screen has no Undo of its
// own, and only until its time runs out.
export function waitingUndo(queue: ToastQueue, now: number): (() => void) | null {
    const { shown, queued } = queue;

    if (!queued?.onUndo || shown?.onUndo || (queued.expiresAt ?? 0) < now)
        return null;

    return queued.onUndo;
}
