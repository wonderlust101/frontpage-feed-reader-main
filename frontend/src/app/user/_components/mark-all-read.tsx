'use client';

// "Mark N as read" for a list, under its title and at its end: a quiet button worded with the sidebar's own count. On
// All items it asks first (everything the reader follows); other lists mark at once, with the Undo toast.

import { useQuery } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { formatCount } from '@/components/app-shell/nav-entries';
import { categoriesQuery } from '@/features/categories/categories-query';
import { unreadFor } from '@/features/items/item-counts';
import type { ItemScope } from '@/features/items/items-query';
import { useReadActions } from '../_lib/shared-library';

interface MarkAllReadProps {
    scope: ItemScope;
    name: string;
}

export function MarkAllRead({ scope, name }: MarkAllReadProps) {
    const { markAllRead } = useReadActions();
    const { data: unread = 0 } = useQuery({ ...categoriesQuery, select: (list) => unreadFor(scope, list) });
    const [isConfirming, setIsConfirming] = useState(false);
    // The dialog goes to the body (it can't sit in the counts line's paragraph), so only once there is a browser body.
    const isLive = useSyncExternalStore(subscribeToNothing, () => true, () => false);

    function confirm() {
        setIsConfirming(false);
        void markAllRead(scope, name);
    }

    return (
        <>
            {/* At 0 it keeps its place, invisible (and out of the Tab order), so nothing beside it moves. */}
            <button
                type="button"
                aria-hidden={unread === 0 || undefined}
                onClick={() => (scope.kind === 'all' ? setIsConfirming(true) : void markAllRead(scope, name))}
                className={`inline-flex min-h-6 items-center gap-1.5 font-medium text-ink underline decoration-[1.5px] underline-offset-4 hover:decoration-[3px] pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5 ${unread === 0 ? 'invisible' : ''}`}
            >
                <Icon name="mark-all-read" size="inline" />
                Mark {formatCount(Math.max(unread, 1))} as read
            </button>
            {isLive && scope.kind === 'all' && createPortal(
                <ConfirmDialog open={isConfirming} title={`Mark all ${unread.toLocaleString()} articles as read?`} confirmLabel="Mark as read" tone="primary" onConfirm={confirm} onCancel={() => setIsConfirming(false)}>
                    Everything in every feed you follow. You can undo it for 10 seconds.
                </ConfirmDialog>,
                document.body,
            )}
        </>
    );
}

function subscribeToNothing() {
    return () => {};
}
