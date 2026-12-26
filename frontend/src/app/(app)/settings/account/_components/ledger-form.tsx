'use client';

// An open row's form and its two buttons: its first field takes the focus and Escape closes it. While it saves, nothing on
// the page can close it or send it twice, so a failure has its form to show in.

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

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

// A save longer than this is said aloud: "Saving…" is only on the button, and focus may be in a field.
const SLOW_SAVE_MS = 1000;

export function LedgerForm({ isBusy, submitLabel, closeLabel, note, className, onSubmit, onClose, children }: LedgerFormProps) {
    const form = useRef<HTMLFormElement>(null);
    const { announce } = useFeedbackActions();

    // Not the form library's setFocus: it waits a tick, and useFocusWhenClosed would take the focus in between.
    useLayoutEffect(() => {
        const field = form.current?.querySelector<HTMLInputElement>('input:not([hidden])');

        field?.focus();
        field?.select();
    }, []);

    useEffect(() => {
        if (!isBusy)
            return;

        const timer = setTimeout(() => announce('Saving…'), SLOW_SAVE_MS);

        return () => clearTimeout(timer);
    }, [isBusy, announce]);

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
                    {/* Both labels share one cell, so the button is as wide as the wider one and never changes. */}
                    <span className="grid items-center justify-items-center">
                        <span aria-hidden={isBusy || undefined} className={`col-start-1 row-start-1 ${isBusy ? 'invisible' : ''}`}>
                            {submitLabel}
                        </span>
                        <span aria-hidden={!isBusy || undefined} className={`col-start-1 row-start-1 inline-flex items-center gap-2 ${isBusy ? '' : 'invisible'}`}>
                            <Icon name="loading" className="motion-safe:animate-spin" />
                            Saving…
                        </span>
                    </span>
                </Button>
                <Button variant="quiet" aria-disabled={isBusy || undefined} onClick={close}>
                    {closeLabel}
                </Button>
                {note}
            </div>
        </form>
    );
}
