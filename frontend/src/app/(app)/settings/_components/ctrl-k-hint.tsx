'use client';

// One quiet line under Settings' tiles teaching the jump shortcut. CSS shows it only for a fine pointer (no flash after
// load); the key says ⌘K on Apple devices once hydrated, in a keycap wide enough for either, so nothing shifts.

import { useIsApplePlatform } from '@/lib/hooks/use-is-apple-platform';

export function CtrlKHint() {
    const shortcut = useIsApplePlatform() ? '⌘K' : 'Ctrl K';

    return (
        <p className="mt-3 hidden text-meta text-muted pointer-fine:block">
            Know what you&apos;re after? Press{' '}
            <kbd className="inline-block min-w-[3.75em] rounded-tag border border-edge bg-workspace px-1.5 text-center font-sans font-semibold text-ink-2">{shortcut}</kbd> to jump to
            it.
        </p>
    );
}
