'use client';

// Marks its content data-waiting until it is half in view, for a moment that plays once there (CSS keys off it). Without a
// script nothing waits.

import type { ReactNode } from 'react';
import { useSeenOnce } from '../_hooks/use-seen-once';

export function SeenOnce({ className, children }: { className?: string; children: ReactNode }) {
    const { ref, isWaiting } = useSeenOnce<HTMLDivElement>();

    return (
        <div ref={ref} className={className} data-waiting={isWaiting || undefined}>
            {children}
        </div>
    );
}
