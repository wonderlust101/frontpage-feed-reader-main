// "Marked as read" after marking everything in a list, with Undo: one wording for the reader and the guest.

import type { NewToast } from '@/components/feedback/toast-queue';

// Withdrawn as one when Undo runs.
export const MARKED_GROUP = 'marked-read';

// `onUndo`: null when the change was too big to undo.
export function markedToast(name: string, onUndo: (() => void) | null, refocus?: () => void): NewToast {
    return {
        tone: 'done',
        icon: 'mark-all-read',
        lead: 'Marked as read',
        name: `Everything in ${name}`,
        message: onUndo ? undefined : 'This one was too big to undo.',
        onUndo: onUndo ?? undefined,
        refocus,
        group: MARKED_GROUP,
    };
}

// Undo pressed in the toast takes it away from under focus (already gone to the body, or still in it); Ctrl/Cmd+Z
// pressed elsewhere leaves focus where it is.
export function isFocusLostToToast(): boolean {
    const active = document.activeElement;

    return active === null || active === document.body || active.closest('.toast') !== null;
}
