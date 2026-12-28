// The rows while the session is read, each as tall as the row that replaces it at any text size: only the reader's own
// words are drawn as bars, and no reader data is in them.

import { buttonClassName } from '@/components/ui/button';
import { DeleteAccountBlock } from './delete-account-row';
import { DevicesSkeleton } from './devices-skeleton';
import { LedgerColumns } from './ledger-columns';
import { LedgerListRow, LedgerRow } from './ledger-row';
import { BAR } from './skeleton-bar';

const BUTTON = buttonClassName('secondary', 'pointer-events-none border-transparent! bg-skeleton!', 'grow');

export function AccountSkeleton() {
    return (
        <div aria-hidden="true">
            <LedgerColumns
                first={(
                    <>
                        <LedgerRow label="Name" action={<ButtonBar label="Edit Name" />}>
                            <div className="flex items-center gap-5 @max-[34em]:gap-3 @max-[14em]:flex-col @max-[14em]:items-start">
                                <span className="name-sticker">
                                    <span className="name-sticker-slot" />
                                </span>
                                <p className="type-headline">
                                    <span className={`${BAR} w-[5em]`} />
                                </p>
                            </div>
                        </LedgerRow>
                        <LedgerRow label="Email" action={<ButtonBar label="Change Email" />}>
                            <p className="text-ui">
                                <span className={`${BAR} w-[11em]`} />
                            </p>
                            <p className="mt-0.5 text-meta">
                                <span className={`${BAR} w-[7em]`} />
                            </p>
                        </LedgerRow>
                        <LedgerRow label="Password" action={<ButtonBar label="Change Password" />}>
                            {/* The row's own sentence (password-row.tsx): it never changes, so it wraps the same here. */}
                            <p className="text-ui text-ink-2">You’ll need your current one to change it.</p>
                        </LedgerRow>
                    </>
                )}
                second={(
                    <>
                        <LedgerListRow label="Devices">
                            <DevicesSkeleton />
                        </LedgerListRow>
                        <DeleteAccountBlock action={<ButtonBar label="Delete Account" />} />
                    </>
                )}
            />
        </div>
    );
}

// As wide as the button to come: its label is there, unseen.
function ButtonBar({ label }: { label: string }) {
    return (
        <span className={BUTTON}>
            <span className="invisible">{label}</span>
        </span>
    );
}
