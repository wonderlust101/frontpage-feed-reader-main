'use client';

// An open row's form and its two buttons: its first field takes the focus and Escape closes it. While it saves nothing
// can close it or send it twice, so a failure always has its form to show in.

import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react';
import { Button } from '@/components/ui/button';

interface LedgerFormProps {
    isBusy: boolean;
    submitLabel: string;
    closeLabel: string;
    // After the buttons: how the form stands.
    note?: ReactNode;
    className: string;
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => Promise<void>;
    onClose: () => void;
    children: ReactNode;
}

export function LedgerForm({ isBusy, submitLabel, closeLabel, note, className, onSubmit, onClose, children }: LedgerFormProps) {
    const form = useRef<HTMLFormElement>(null);

    // Not the form library's setFocus: it waits a tick, and useFocusWhenClosed would take the focus in between.
    useLayoutEffect(() => {
        const field = form.current?.querySelector<HTMLInputElement>('input:not([hidden])');

        field?.focus();
        field?.select();
    }, []);

    function submit(event: SubmitEvent<HTMLFormElement>) {
        if (isBusy)
            event.preventDefault();
        else
            void onSubmit(event);
    }

    function close() {
        if (!isBusy)
            onClose();
    }

    // Escape also cancels a word being composed (Japanese, Chinese); that one is not for the form.
    function closeOnEscape(event: KeyboardEvent) {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing)
            close();
    }

    return (
        <form ref={form} noValidate method="post" onSubmit={submit} onKeyDown={closeOnEscape} className={`grid ${className}`}>
            {children}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button type="submit" size="grow" aria-busy={isBusy || undefined}>
                    {/* The label keeps its room while "Saving…" stands in for it, so nothing beside it moves. */}
                    <span className="grid justify-items-center">
                        <span aria-hidden={isBusy || undefined} className={`col-start-1 row-start-1 ${isBusy ? 'invisible' : ''}`}>
                            {submitLabel}
                        </span>
                        {isBusy && <span className="col-start-1 row-start-1">Saving…</span>}
                    </span>
                </Button>
                <Button variant="quiet" aria-disabled={isBusy || undefined} onClick={close} className="aria-disabled:cursor-progress">
                    {closeLabel}
                </Button>
                {note}
            </div>
        </form>
    );
}
