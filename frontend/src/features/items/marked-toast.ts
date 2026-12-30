// "Marked as read" after marking everything in a list, with Undo: one wording for the reader and the guest.

import { UNDO_WINDOW_MS, type NewToast } from '@/components/feedback/toast-queue';
import { inList } from '@/lib/home-name';

// Withdrawn as one when Undo runs.
export const MARKED_GROUP = 'marked-read';

// What was marked in the list called `name`. `left`: still unread, having arrived since the list was read. `marking`: how
// many the button said, where it did; the counts can't tell, as more may have arrived since they were read.
export function whatWasMarked(name: string, left: number, marking?: number | null): string {
    if (left === 0)
        return `Everything ${inList(name)}`;

    return marking ? `${marking.toLocaleString()} ${marking === 1 ? 'article' : 'articles'} ${inList(name)}` : `Articles shown ${inList(name)}`;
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
        windowMs: onUndo ? UNDO_WINDOW_MS : undefined,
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
