'use client';

// The one modal interruption: destructive actions (what can't be undone, and deleting a category) and sweeping ones
// worth a pause (marking everything read). The backdrop is near-black in both themes, so the page dims rather than fogs.

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ACTION_BUTTON, ACTION_ROW } from './action-row';
import { Button } from './button';

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    children: ReactNode;
    confirmLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
    // `primary` where nothing is lost (it can be undone): red is kept for what destroys.
    tone?: 'destructive' | 'primary';
}

// Every way of closing other than confirm calls `onCancel`.
export function ConfirmDialog({ open, title, children, confirmLabel, onConfirm, onCancel, tone = 'destructive' }: ConfirmDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const textId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;

        if (open && !dialog?.open) {
            dialog?.showModal();
            // By hand: the browser would pick the first button, the confirm, and React's autoFocus does nothing in a dialog.
            cancelRef.current?.focus();
        } else if (!open && dialog?.open) {
            dialog.close();
        }
    }, [open]);

    // Next hides a page the reader leaves, and a box left open would stay over the next one and block it.
    useLayoutEffect(() => {
        const dialog = dialogRef.current;

        return () => dialog?.close();
    }, []);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            // Read out as it opens: Cancel has the focus, which is past the text.
            aria-describedby={textId}
            onClose={(event) => {
                // Closed by leaving the page.
                if (open && !event.currentTarget.open)
                    onCancel();
            }}
            onCancel={(event) => {
                event.preventDefault();
                onCancel();
            }}
            className="pop-dialog m-auto w-[min(32rem,calc(100vw-2rem))] rounded-stage border-[1.5px] border-ink bg-ground p-6 text-ink shadow-slab backdrop:bg-on-field/45 md:p-8"
        >
            <h2 id={titleId} className="type-headline wrap-anywhere">
                {title}
            </h2>
            <div id={textId} className="mt-3 text-ui text-ink-2 wrap-anywhere">{children}</div>
            {/* Cancel takes focus, so Enter never confirms by accident; the confirm still comes first, on top on phones. */}
            <div className={`mt-8 ${ACTION_ROW}`}>
                {/* Closed, it shows a moment longer as it fades: a second press then is not another yes. */}
                <Button variant={tone} className={ACTION_BUTTON} onClick={() => dialogRef.current?.open && onConfirm()}>
                    {confirmLabel}
                </Button>
                <Button variant="secondary" className={ACTION_BUTTON} onClick={onCancel} ref={cancelRef}>
                    Cancel
                </Button>
            </div>
        </dialog>
    );
}
