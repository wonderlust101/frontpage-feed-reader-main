'use client';

// An open row's form: its first field takes the focus, Escape closes it, and a second press while the first is on its way
// sends nothing.

import { useLayoutEffect, useRef, type ReactNode, type SubmitEvent } from 'react';

interface LedgerFormProps {
    isBusy: boolean;
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => Promise<void>;
    onClose: () => void;
    className: string;
    children: ReactNode;
}

export function LedgerForm({ isBusy, onSubmit, onClose, className, children }: LedgerFormProps) {
    const form = useRef<HTMLFormElement>(null);

    // Not the form library's setFocus: it waits a tick, and useFocusWhenClosed would take the focus in between.
    useLayoutEffect(() => {
        const field = form.current?.querySelector('input');

        field?.focus();
        field?.select();
    }, []);

    function submit(event: SubmitEvent<HTMLFormElement>) {
        if (isBusy)
            event.preventDefault();
        else
            void onSubmit(event);
    }

    return (
        <form ref={form} noValidate method="post" onSubmit={submit} onKeyDown={(event) => event.key === 'Escape' && onClose()} className={`grid ${className}`}>
            {children}
        </form>
    );
}
