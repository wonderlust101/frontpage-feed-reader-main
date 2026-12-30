'use client';

// "Mark all read" can be taken back, so it confirms with a toast and Undo; "Unsubscribe" cannot, so it asks first. A
// save that failed says so in an error toast that waits for the reader.

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon, type IconName } from '@/components/ui/icon';
import { Toast } from '@/components/feedback/toast';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast-queue';
import { HOME_NAME } from '@/lib/home-name';

interface DemoToast { icon: IconName; lead: string; name: string }

const MARKED_READ: DemoToast = { icon: 'mark-all-read', lead: 'Marked as read', name: `Everything on ${HOME_NAME}` };

const UNDONE: DemoToast = { icon: 'undo', lead: 'Undone', name: '12 items are unread again' };

export function ToastDemo() {
    const [toast, setToast] = useState<DemoToast | null>(null);

    return (
        <div className="flex flex-col items-start gap-6">
            <Button variant="secondary" onClick={() => setToast(MARKED_READ)}>
                <Icon name="mark-all-read" size="action" />
                Mark All Read
            </Button>
            <div role="status" className="w-full">
                {toast && (
                    <Toast
                        key={toast.lead}
                        tone="done"
                        icon={toast.icon}
                        lead={toast.lead}
                        onUndo={toast === MARKED_READ ? () => setToast(UNDONE) : undefined}
                        name={toast.name}
                        windowMs={UNDO_WINDOW_MS}
                        onDismiss={() => setToast(null)}
                    />
                )}
            </div>
        </div>
    );
}

export function ErrorToastDemo() {
    const [isShown, setIsShown] = useState(true);

    return (
        <div className="flex flex-col items-start gap-6">
            <Button variant="secondary" onClick={() => setIsShown(true)}>
                <Icon name="offline" size="action" />
                Recolor While Offline
            </Button>
            <div role="status" className="w-full">
                {isShown && (
                    <Toast tone="error" lead="Couldn’t change the color" onRetry={() => setIsShown(false)} onDismiss={() => setIsShown(false)}>
                        Design is back to Sky. You’re offline. Reconnect, then try again.
                    </Toast>
                )}
            </div>
        </div>
    );
}

export function ConfirmDemo() {
    const [isOpen, setIsOpen] = useState(false);
    const [outcome, setOutcome] = useState('');

    return (
        <div className="flex flex-col items-start gap-4">
            <Button variant="destructive" onClick={() => setIsOpen(true)}>
                <Icon name="delete" size="action" />
                Unsubscribe
            </Button>
            <p aria-live="polite" className="text-meta text-ink-2">
                {outcome}
            </p>
            <ConfirmDialog
                open={isOpen}
                title="Unsubscribe from Netlify Blog?"
                confirmLabel="Unsubscribe"
                onConfirm={() => {
                    setIsOpen(false);
                    setOutcome('Unsubscribed (demo: nothing was removed).');
                }}
                onCancel={() => {
                    setIsOpen(false);
                    setOutcome('Kept Netlify Blog.');
                }}
            >
                Its 48 saved and unread items go too. You can subscribe again later, but read history won’t come back.
            </ConfirmDialog>
        </div>
    );
}
