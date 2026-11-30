'use client';

// A short message after an action, in two mirrored tones. "done" offers Undo while a Lemon line runs down the time
// left, paused while the reader points at or focuses the toast. "error" says a save failed, offers Try again, and
// waits for the reader: its full red line never runs down.

import { useEffect, type ReactNode } from 'react';
import { isTypingTarget } from '@/lib/typing-target';
import { Icon, type IconName } from './icon';

type ToastProps = {
    tone: 'done' | 'error';
    // What happened, in bold before the message: "Deleted." or "Not saved.".
    lead: string;
    children: ReactNode;
    // The done tone's icon; an error always shows the error icon.
    icon?: IconName;
    onUndo?: () => void;
    onRetry?: () => void;
    onDismiss: () => void;
};

// Long enough for a keyboard or screen-reader user to reach Undo; the pause on focus covers anyone slower (WCAG 2.2.1).
export const UNDO_WINDOW_MS = 10_000;

// Place it in a region with role="status" (the app shell has one), so screen readers hear each new message.
export function Toast({ tone, lead, children, icon = 'undo', onUndo, onRetry, onDismiss }: ToastProps) {
    const isError = tone === 'error';

    useEffect(() => {
        if (!onUndo)
            return;

        function undoOnShortcut(event: KeyboardEvent) {
            if (!isTypingTarget(event.target) && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                onUndo?.();
            }
        }

        window.addEventListener('keydown', undoOnShortcut);

        return () => window.removeEventListener('keydown', undoOnShortcut);
    }, [onUndo]);

    return (
        <div className="toast relative flex min-h-12 w-full max-w-md items-center gap-3 overflow-hidden rounded-control bg-ink py-2 pr-1.5 pl-4 text-ui text-ground">
            <Icon name={isError ? 'error' : icon} className={isError ? 'text-toast-error' : 'toast-done-icon'} />
            <p className="flex-1 font-medium">
                <b className={`font-bold ${isError ? 'text-toast-error' : ''}`}>{lead}</b> {children}
                {onUndo && <span className="sr-only"> Press Control or Command Z to undo.</span>}
            </p>
            {onUndo && <ToastAction icon="undo" label="Undo" onClick={onUndo} />}
            {onRetry && <ToastAction icon="refresh" label="Try again" onClick={onRetry} />}
            <button type="button" onClick={onDismiss} className="grid size-9 flex-none place-items-center rounded-toggle hover:bg-ground/15">
                <Icon name="close" size="action" label="Dismiss" />
            </button>
            {isError ? (
                <span aria-hidden="true" className="toast-error-line absolute inset-x-0 bottom-0 h-[5px] bg-toast-error" />
            ) : (
                <span aria-hidden="true" className="toast-track absolute inset-x-0 bottom-0 h-[5px] bg-field-lemon/22">
                    <span className="toast-timer block h-full bg-field-lemon" style={{ animationDuration: `${UNDO_WINDOW_MS}ms` }} onAnimationEnd={onDismiss} />
                </span>
            )}
        </div>
    );
}

function ToastAction({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex h-9 flex-none items-center gap-2 rounded-toggle px-3 font-semibold underline decoration-1 underline-offset-4 hover:decoration-2"
        >
            <Icon name={icon} size="inline" />
            {label}
        </button>
    );
}
