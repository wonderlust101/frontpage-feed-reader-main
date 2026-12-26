// The rows while the session is read: their labels are known, so only the values wait. No reader data is in them.

import { LedgerRow } from './ledger-row';

export function AccountSkeleton() {
    return (
        <div aria-hidden="true">
            <LedgerRow label="Email">
                <span className="block h-4 w-48 max-w-full rounded-full bg-skeleton" />
            </LedgerRow>
        </div>
    );
}
