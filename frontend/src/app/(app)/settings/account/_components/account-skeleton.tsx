// The rows while the session is read: their labels are known, so only the values wait. No reader data is in them.

import { LedgerRow } from './ledger-row';

const BUTTON = <span className="block h-11 w-28 rounded-control bg-skeleton" />;

export function AccountSkeleton() {
    return (
        <div aria-hidden="true">
            <LedgerRow label="Name" action={BUTTON}>
                <div className="flex items-center gap-5 @max-[34em]:gap-3 @max-[14em]:flex-col @max-[14em]:items-start">
                    <span className="name-sticker">
                        <span className="name-sticker-slot" />
                    </span>
                    <span className="h-6 w-40 min-w-0 rounded-full bg-skeleton" />
                </div>
            </LedgerRow>
            <LedgerRow label="Email">
                <span className="block h-4 w-48 max-w-full rounded-full bg-skeleton" />
            </LedgerRow>
            <LedgerRow label="Password" action={BUTTON}>
                <span className="block h-4 w-56 max-w-full rounded-full bg-skeleton" />
            </LedgerRow>
        </div>
    );
}
