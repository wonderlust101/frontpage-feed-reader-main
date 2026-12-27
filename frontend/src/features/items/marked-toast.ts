// "Marked as read" after marking everything in a list, with Undo: one wording for the reader and the guest.

import type { NewToast } from '@/components/feedback/toast-queue';

// Withdrawn as one when Undo runs.
export const MARKED_GROUP = 'marked-read';

// What was marked in the list called `name`: `unread` before, `left` after. What arrived since the list was read is left.
export function whatWasMarked(name: string, unread: number, left: number): string {
    const marked = unread - left;

    if (left === 0)
        return `Everything in ${name}`;

    return marked > 0 ? `${marked.toLocaleString()} ${marked === 1 ? 'article' : 'articles'} in ${name}` : `Articles in ${name}`;
}

// `what`: what was marked. `onUndo`: null when the change was too big to undo.
export function markedToast(what: string, onUndo: (() => void) | null, refocus?: () => void): NewToast {
    return {
        tone: 'done',
        icon: 'mark-all-read',
        lead: 'Marked as read',
        name: what,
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
