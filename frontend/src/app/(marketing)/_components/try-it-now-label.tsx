'use client';

// Try it now's label inside its link: "Opening…" while the feed loads (skipped when it was prefetched), in the same box,
// so the button keeps its width.

import { useLinkStatus } from 'next/link';
import { Icon } from '@/components/ui/icon';

export function TryItNowLabel() {
    const { pending } = useLinkStatus();

    return (
        <span className="grid *:[grid-area:1/1] *:flex *:items-center *:justify-center *:gap-2">
            <span className={pending ? 'invisible' : ''}>Try It Now</span>
            <span className={pending ? '' : 'invisible'}>
                {/* Spins only while shown, so a hidden spinner costs nothing. */}
                <Icon name="loading" size="action" className={pending ? 'motion-safe:animate-spin' : ''} />
                Opening…
            </span>
        </span>
    );
}
