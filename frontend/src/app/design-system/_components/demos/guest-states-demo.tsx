'use client';

// What a signed-out visitor meets: the account offer ending a list, a feed with nothing in 30 days, and the toast after
// an ended session. They are the app's own components; Sign in here only pretends.

import { useState } from 'react';
import { Toast } from '@/components/feedback/toast';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast-queue';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { AccountOffer } from '@/features/auth/components/account-offer';
import { ListEmpty } from '@/features/items/components/list-empty';

export function AccountOfferDemo() {
    return <AccountOffer className="max-w-xl" />;
}

export function QuietFeedDemo() {
    return <ListEmpty kind="quiet" name="Smashing Magazine" pageColor="var(--color-field-sky)" siteUrl="https://www.smashingmagazine.com" isGuest />;
}

export function SignedOutToastDemo() {
    const [isShown, setIsShown] = useState(false);

    return (
        <div className="flex flex-col items-start gap-6">
            <Button variant="secondary" onClick={() => setIsShown(true)}>
                <Icon name="sign-out" size="action" />
                Show the Message
            </Button>
            <div role="status" className="w-full">
                {isShown && (
                    <Toast tone="done" icon="sign-out" disc="var(--color-field-sky)" lead="Signed out" action={{ label: 'Sign In', href: '/sign-in' }} windowMs={UNDO_WINDOW_MS} onDismiss={() => setIsShown(false)}>
                        Sign in to see your feeds.
                    </Toast>
                )}
            </div>
        </div>
    );
}
