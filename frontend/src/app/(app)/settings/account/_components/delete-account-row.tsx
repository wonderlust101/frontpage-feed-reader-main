'use client';

// The page's last row, in a block of its own. Its button only opens the dialog that asks for the password.

import type { SessionUser } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { devicesQuery } from '../_lib/devices-query';
import { DeleteAccountDialog } from './delete-account-dialog';
import { LedgerRow } from './ledger-row';

interface DeleteAccountRowProps {
    user: SessionUser;
    // Another row is saving.
    isLocked: boolean;
    // Ctrl K sent the reader here, and they haven't been brought to the button yet.
    isAsked: boolean;
    onReached: () => void;
}

export function DeleteAccountRow({ user, isLocked, isAsked, onReached }: DeleteAccountRowProps) {
    const buttonRef = useRef<HTMLButtonElement>(null);
    // Only looked at: the Devices row reads the list. Until it is here (or failed) this row is unseen, so it can't be focused.
    const { data, errorUpdatedAt } = useQuery({ ...devicesQuery(user.id), enabled: false });
    const isShown = data !== undefined || errorUpdatedAt > 0;
    // Each opening has its number, so each is a new dialog and nothing typed comes back. Two counts, not one put back to 0:
    // the button can be pressed in the very moment the last one ends.
    const [opened, setOpened] = useState(0);
    const [closed, setClosed] = useState(0);

    const reach = useEffectEvent(() => {
        buttonRef.current?.scrollIntoView({ block: 'center' });
        buttonRef.current?.focus({ preventScroll: true });
        onReached();
    });

    useEffect(() => {
        if (isAsked && isShown)
            reach();
    }, [isAsked, isShown]);

    const open = (
        <Button
            ref={buttonRef}
            variant="secondary"
            size="grow"
            className="text-error!"
            aria-haspopup="dialog"
            aria-disabled={isLocked || undefined}
            onClick={isLocked ? undefined : () => setOpened((count) => count + 1)}
        >
            Delete Account
        </Button>
    );

    return (
        <>
            <DeleteAccountBlock action={open} />
            {/* Beside the row, not in it: the row's styles would reach the dialog's buttons. */}
            {opened > closed && <DeleteAccountDialog key={opened} user={user} onClosed={() => setClosed(opened)} />}
        </>
    );
}

// The row's words alone, which the loading page draws too.
export function DeleteAccountBlock({ action }: { action: ReactNode }) {
    return (
        <div className="ledger-apart">
            <LedgerRow label="Delete account" action={action}>
                <p className="text-ui text-pretty text-ink-2">
                    We’ll delete your feeds and categories too, and forget what you’ve read. <span className="inline-block">You can’t undo this.</span>
                </p>
            </LedgerRow>
        </div>
    );
}
