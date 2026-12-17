'use client';

// Marks its content data-seen the first time it is half in view, for a moment that plays once there (CSS keys off it).

import type { ReactNode } from 'react';
import { useSeenOnce } from '../_hooks/use-seen-once';

export function SeenOnce({ className, children }: { className?: string; children: ReactNode }) {
    const { ref, seen } = useSeenOnce<HTMLDivElement>();

    return (
        <div ref={ref} className={className} data-seen={seen || undefined}>
            {children}
        </div>
    );
}
