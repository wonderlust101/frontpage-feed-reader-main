// The Account page's rows (components.css, "ledger"): a fact, its value and its action, or, open, the form that edits it.

import { useId, type ReactNode } from 'react';

// What the ledger tells a row that opens, and hears from it.
export interface OpenableRowProps {
    isOpen: boolean;
    // Another row is saving: this one can't be opened until it ends.
    isLocked: boolean;
    onOpen: () => void;
    onClose: () => void;
    onSaving: (isSaving: boolean) => void;
}

interface LedgerFormRowProps {
    label: string;
    children: ReactNode;
}

interface LedgerRowProps extends LedgerFormRowProps {
    action?: ReactNode;
    // A line under the row, which leaves the label, the value and the action where they are.
    hint?: ReactNode;
}

export function LedgerRow({ label, action, hint, children }: LedgerRowProps) {
    const labelId = useId();

    return (
        <section aria-labelledby={labelId} className="ledger-row">
            <h2 id={labelId} className="text-ui font-bold">
                {label}
            </h2>
            <div className="ledger-value">{children}</div>
            {hint && <p className="ledger-hint text-meta text-ink-2">{hint}</p>}
            {action}
        </section>
    );
}

// A row that holds a list: its label stands by the first entry.
export function LedgerListRow({ label, children }: LedgerFormRowProps) {
    const labelId = useId();

    return (
        <section aria-labelledby={labelId} className="ledger-row" data-list>
            <h2 id={labelId} className="text-ui font-bold">
                {label}
            </h2>
            <div className="ledger-list">{children}</div>
        </section>
    );
}

export function LedgerFormRow({ label, children }: LedgerFormRowProps) {
    const labelId = useId();

    return (
        <section aria-labelledby={labelId} className="ledger-row" data-open>
            <h2 id={labelId} className="text-ui font-bold">
                {label}
            </h2>
            <div className="ledger-form">{children}</div>
        </section>
    );
}
