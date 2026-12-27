'use client';

// A link's label, "Opening…" from the click until the next page is there (skipped when that was fetched ahead), in the same
// box, so the link keeps its width.

import { useLinkStatus } from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

// `isText`: for a short text link, narrower than the word: that runs out of the box to the left, where there is room.
export function OpeningLabel({ isText = false, children }: { isText?: boolean; children: ReactNode }) {
    const { pending } = useLinkStatus();

    if (isText) {
        return (
            <span className="relative">
                <span className={pending ? 'invisible' : ''}>{children}</span>
                {pending && <span className="absolute top-0 right-0 whitespace-nowrap underline decoration-1 underline-offset-4">Opening…</span>}
            </span>
        );
    }

    return (
        <span className="grid grid-cols-[minmax(0,1fr)] *:[grid-area:1/1] *:flex *:items-center *:justify-center *:gap-2">
            <span className={pending ? 'invisible' : ''}>{children}</span>
            <span className={pending ? '' : 'invisible'}>
                {/* Spins only while shown, so a hidden spinner costs nothing. */}
                <Icon name="loading" size="action" className={pending ? 'motion-safe:animate-spin' : ''} />
                Opening…
            </span>
        </span>
    );
}
