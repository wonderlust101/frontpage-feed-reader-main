'use client';

// A panel that rises from the bottom of a touch screen: a native modal <dialog>, so focus stays inside, Escape closes it
// and focus goes back to what opened it. A tap on the dimmed page above it closes it too.

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icon';

interface BottomSheetProps {
    open: boolean;
    title: string;
    onClose: () => void;
    // After it has closed and focus is back where it was: the moment to move focus elsewhere.
    onClosed?: () => void;
    children: ReactNode;
}

export function BottomSheet({ open, title, onClose, onClosed, children }: BottomSheetProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;

        if (open && !dialog?.open) {
            dialog?.showModal();
        } else if (!open && dialog?.open) {
            dialog.close();
        }
    }, [open]);

    // Next hides a page the reader leaves, and a sheet left open would stay over the next one and block it.
    useLayoutEffect(() => {
        const dialog = dialogRef.current;

        return () => dialog?.close();
    }, []);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            // React passes a nested dialog's close up the tree: only the sheet's own counts.
            onClose={(event) => {
                if (event.target !== event.currentTarget)
                    return;

                // Closed by leaving the page.
                if (open && !event.currentTarget.open)
                    onClose();

                onClosed?.();
            }}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            // The sheet's content fills the dialog, so a click on the dialog itself landed on the backdrop.
            onClick={(event) => {
                if (event.target === event.currentTarget)
                    onClose();
            }}
            className="bottom-sheet mt-auto mb-0 w-full max-w-none rounded-t-stage border-t-[1.5px] border-ink bg-ground p-0 text-ink backdrop:bg-on-field/45"
        >
            <div className="flex max-h-[85dvh] flex-col overflow-y-auto px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <div className="flex items-center justify-between gap-3 pl-2">
                    <h2 id={titleId} className="min-w-0 text-ui font-bold wrap-anywhere">
                        {title}
                    </h2>
                    <button type="button" onClick={onClose} className="grid size-11 flex-none place-items-center rounded-toggle hover:bg-ink/6">
                        <Icon name="close" label="Close" />
                    </button>
                </div>
                {children}
            </div>
        </dialog>
    );
}
