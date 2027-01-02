'use client';

// A dropped feed's Undo on the row it landed on, in the count's place: the 20px undo sticker and a real Undo button
// (beside the row's link, never in it), for the toast's undo window, paused while the row is pointed at or focused.

import { useEffect, useEffectEvent, useLayoutEffect } from 'react';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast-queue';
import { Icon } from '@/components/ui/icon';
import { isTypingTarget } from '@/lib/typing-target';

interface RowUndoProps {
    label: string;
    // When the feed was dropped (ms).
    since: number;
    onUndo: () => void;
    onEnd: () => void;
}

export function RowUndo({ label, since, onUndo, onEnd }: RowUndoProps) {
    const endIfOver = useEffectEvent(() => {
        if (Date.now() - since >= UNDO_WINDOW_MS)
            onEnd();
    });

    // The row was gone as its window ended (the menu was closed): drawn again, its timer would start over.
    useLayoutEffect(() => endIfOver(), []);

    useEffect(() => {
        // shortcut: caught first and kept, so one press undoes the drop and not also a toast's action shown meanwhile;
        // if both can show together often, give Ctrl+Z to whichever came last.
        function undoOnShortcut(event: KeyboardEvent) {
            if (!isTypingTarget(event.target) && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                event.stopImmediatePropagation();
                onUndo();
            }
        }

        window.addEventListener('keydown', undoOnShortcut, { capture: true });

        return () => window.removeEventListener('keydown', undoOnShortcut, { capture: true });
    }, [onUndo]);

    return (
        <span className="row-undo flex items-center gap-1 rounded-full bg-panel py-0.5 pr-1 pl-0.5">
            <span aria-hidden="true" className="grid size-5 flex-none -rotate-10 place-items-center rounded-full border-[1.5px] border-on-field bg-field-lemon text-on-field">
                <Icon name="undo" size="inline" className="size-3" />
            </span>
            <button
                type="button"
                onClick={onUndo}
                title="Ctrl or ⌘ + Z"
                aria-keyshortcuts="Control+Z Meta+Z"
                className="min-h-6 rounded-tag px-1 text-ui font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2"
            >
                Undo<span className="sr-only"> {label}</span>
            </button>
            <span aria-hidden="true" className="toast-timer absolute size-0" style={{ '--toast-window': `${UNDO_WINDOW_MS}ms` }} onAnimationEnd={onEnd} />
        </span>
    );
}
