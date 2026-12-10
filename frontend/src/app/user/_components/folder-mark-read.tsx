'use client';

// A day folder's "Mark N as read", at its tab line's end: the folder's loaded unread rows, with Undo. Worded with the
// folder's pill count ("Mark 4 shown as read" when Load more cut the folder) and hidden in place at 0, so nothing moves.

import type { ItemSummary } from '@frontpage/shared';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import { Icon } from '@/components/ui/icon';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { useReadActions } from '../_lib/shared-library';

interface FolderMarkReadProps {
    items: ItemSummary[];
    // The folder's name, for the toast ("Yesterday").
    label: string;
    // Load more cut the folder off: only the shown rows are marked, and the button says so.
    isCut: boolean;
}

const MARKED_GROUP = 'folder-marked-read';

export function FolderMarkRead({ items, label, isCut }: FolderMarkReadProps) {
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();
    const unread = items.filter((item) => !item.isRead);
    const count = unread.length;
    const text = `Mark ${Math.max(count, 1).toLocaleString()}${isCut ? ' shown' : ''} as read`;

    // The button goes once its rows are read (and Undo takes the toast away): focus goes to the page's title rather than
    // falling to the body, only when it was on the button, the toast or nowhere. Ctrl/Cmd+Z elsewhere leaves it be.
    function focusTitle() {
        const active = document.activeElement;

        if (active === null || active === document.body || active.closest('.toast') !== null || active.hasAttribute('data-folder-mark-read'))
            focusPageHeading({ href: window.location.pathname });
    }

    async function markRead() {
        const marked = unread;

        if (!(await setRead(marked, true)))
            return;

        focusTitle();
        toasts.show({
            tone: 'done',
            icon: 'mark-all-read',
            lead: 'Marked as read',
            message: `${label}: ${marked.length} ${marked.length === 1 ? 'article' : 'articles'}.`,
            onUndo: () => {
                focusTitle();
                toasts.withdraw(MARKED_GROUP);
                void setRead(marked.map((item) => ({ ...item, isRead: true })), false);
            },
            refocus: focusTitle,
            group: MARKED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        });
    }

    return (
        <button
            type="button"
            data-folder-mark-read
            aria-hidden={count === 0 || undefined}
            aria-label={`${text}: ${label}`}
            onClick={() => void markRead()}
            className={`inline-flex min-h-6 items-center gap-1.5 font-medium text-ink underline decoration-[1.5px] underline-offset-4 hover:decoration-[3px] pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5 max-sm:size-8 max-sm:justify-center max-sm:rounded-full max-sm:border-[1.5px] max-sm:border-ink max-sm:pointer-coarse:before:-inset-1.5 ${count === 0 ? 'invisible' : ''}`}
        >
            <Icon name="mark-all-read" size="inline" />
            {/* On a phone the words would wrap under the tab: the icon alone, its name still the whole phrase. */}
            <span className="max-sm:sr-only">{text}</span>
        </button>
    );
}
