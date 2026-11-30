'use client';

// The panel when the reader's categories couldn't load. The icon and headline say it failed, so it never reads as
// "you have none"; All items above it still works.

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

export function CategoryLoadError({ onRetry }: { onRetry: () => Promise<void> }) {
    const [isRetrying, setIsRetrying] = useState(false);

    async function retry() {
        setIsRetrying(true);
        await onRetry();
        setIsRetrying(false);
    }

    return (
        <div role="alert" className="mt-3 flex flex-col items-start gap-3 rule-t px-3 pt-4">
            <Icon name="cloud-off" size="nav" className="text-error" />
            <p className="type-title font-semibold text-error">Couldn&apos;t load your categories</p>
            <p className="text-ui text-ink-2">Your feeds are safe. Check your connection, then try again.</p>
            <Button variant="secondary" onClick={retry} disabled={isRetrying} aria-busy={isRetrying || undefined}>
                <Icon name="refresh" className={isRetrying ? 'motion-safe:animate-spin motion-reduce:animate-pulse' : ''} />
                Try again
            </Button>
        </div>
    );
}
