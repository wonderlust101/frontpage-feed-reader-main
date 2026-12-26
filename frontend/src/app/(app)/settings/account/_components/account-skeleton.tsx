// The rows while the session is read, each as tall as the row that replaces it at any text size: only the reader's own
// words are drawn as bars, and no reader data is in them.

import { buttonClassName } from '@/components/ui/button';
import { LedgerRow } from './ledger-row';

const BAR = 'inline-block h-[0.8em] max-w-full rounded-full bg-skeleton align-middle';

const BUTTON = buttonClassName('secondary', 'border-transparent! bg-skeleton! text-transparent!', 'grow');

export function AccountSkeleton() {
    return (
        <div aria-hidden="true">
            <LedgerRow label="Name" action={<span className={BUTTON}>Edit Name</span>}>
                <div className="flex items-center gap-5 @max-[34em]:gap-3 @max-[14em]:flex-col @max-[14em]:items-start">
                    <span className="name-sticker">
                        <span className="name-sticker-slot" />
                    </span>
                    <p className="type-headline">
                        <span className={`${BAR} w-[5em]`} />
                    </p>
                </div>
            </LedgerRow>
            <LedgerRow label="Email">
                <p className="text-ui">
                    <span className={`${BAR} w-[11em]`} />
                </p>
                <p className="mt-0.5 text-meta">
                    <span className={`${BAR} w-[7em]`} />
                </p>
            </LedgerRow>
            <LedgerRow label="Password" action={<span className={BUTTON}>Change Password</span>}>
                {/* The row's own sentence (password-row.tsx): it never changes, so it wraps the same here. */}
                <p className="text-ui text-ink-2">You’ll need your current one to change it.</p>
            </LedgerRow>
        </div>
    );
}
