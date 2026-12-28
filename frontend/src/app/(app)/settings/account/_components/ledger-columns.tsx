// The Account page's two lists (components.css, "ledger"): side by side where each has room for a whole row, else one list.

import type { ReactNode } from 'react';

interface LedgerColumnsProps {
    first: ReactNode;
    second: ReactNode;
}

export function LedgerColumns({ first, second }: LedgerColumnsProps) {
    return (
        <div className="ledger-page">
            <div className="ledger-columns">
                <div className="ledger-box">
                    <div className="ledger">{first}</div>
                </div>
                <div className="ledger-box">
                    <div className="ledger">{second}</div>
                </div>
            </div>
        </div>
    );
}
