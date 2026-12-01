'use client';

// The one owner of the reader's toast (the rules are in toast-queue.ts). Everything that can raise a toast shares it,
// so a new action's toast always replaces the last one.

import { useEffect, useRef, useState } from 'react';
import { isTypingTarget } from '@/lib/typing-target';
import { closeToast, hasToast, NO_TOASTS, pushToast, waitingUndo, withdrawToast, type ToastMessage, type ToastQueue } from './toast-queue';

export type ToastQueueApi = ReturnType<typeof useToastQueue>;

export function useToastQueue() {
    const [queue, setQueueState] = useState<ToastQueue>(NO_TOASTS);
    // Readable from async work, which may finish after a newer toast has shown.
    const queueRef = useRef<ToastQueue>(NO_TOASTS);
    const lastId = useRef(0);

    useEffect(() => {
        // The waiting toast's Undo still answers Ctrl/Cmd + Z, as the Undo on screen would.
        function undoWaiting(event: KeyboardEvent) {
            const isUndoKey = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z';
            const onUndo = isUndoKey && !isTypingTarget(event.target) ? waitingUndo(queueRef.current, Date.now()) : null;

            if (!onUndo)
                return;

            event.preventDefault();
            onUndo();
        }

        window.addEventListener('keydown', undoWaiting);

        return () => window.removeEventListener('keydown', undoWaiting);
    }, []);

    function setQueue(next: ToastQueue) {
        queueRef.current = next;
        setQueueState(next);
    }

    function nextId(): number {
        lastId.current += 1;

        return lastId.current;
    }

    function close() {
        setQueue(closeToast(queueRef.current, Date.now(), nextId()));
    }

    return {
        toast: queue.shown,
        show: (next: Omit<ToastMessage, 'id'>) => setQueue(pushToast(queueRef.current, { ...next, id: nextId() })),
        has: (group: string) => hasToast(queueRef.current, group),
        withdraw: (group: string) => setQueue(withdrawToast(queueRef.current, group)),
        close,
        // Strictly inside the toast: when its time runs out focus is never there, so an expiring toast moves nothing.
        dismiss: () => {
            if (document.activeElement?.closest('.toast'))
                queueRef.current.shown?.refocus?.();

            close();
        },
        // An inline error is now the news, so an earlier error toast would only compete with it.
        clearError: () => {
            if (queueRef.current.shown?.tone === 'error')
                close();
        },
    };
}

// Undo and Try again remove the toast under the reader's focus. It is only moved when it was there (or nowhere, as after
// a click in Safari), never when Ctrl/Cmd + Z was pressed from somewhere else on the page.
export function isFocusInToast(): boolean {
    const active = document.activeElement;

    return !active || active === document.body || active.closest('.toast') !== null;
}
