// A bar across the workspace's foot, for news about the whole page: a warning that may pass by itself (Lemon) or that it has
// (green). The words, then Try Again and × together at the end. Its colours are the same in both themes.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { TryAgainButton } from './try-again';

interface PageBarProps {
    tone?: 'warning' | 'success';
    icon: IconName;
    title: string;
    // What the reader has meanwhile: beside the title, or under it where the bar is narrow.
    children: ReactNode;
    // Only where trying again is the reader's to do.
    retry?: { isBusy: boolean; onRetry: () => void };
    // None for a bar that leaves by itself, `leavesAfterMs` after it shows: it slides out as that ends.
    onClose?: () => void;
    leavesAfterMs?: number;
}

// The focus ring takes the bar's own ink, whatever the theme.
const TONES = {
    warning: 'bg-field-lemon text-on-field [--color-focus-halo:var(--color-field-lemon)] [--color-focus:var(--color-on-field)]',
    success: 'bg-success-fill text-on-ink [--color-focus-halo:var(--color-success-fill)] [--color-focus:var(--color-on-ink)]',
};

const LEAVE_MS = 140;

export function PageBar({ tone = 'warning', icon, title, children, retry, onClose, leavesAfterMs }: PageBarProps) {
    return (
        <section data-page-bar aria-label={title} style={leavesAfterMs === undefined ? undefined : { animation: `page-bar-leave ${LEAVE_MS}ms var(--ease-out) ${leavesAfterMs - LEAVE_MS}ms forwards` }} className={`page-bar @container border-t-2 border-on-field pb-[env(safe-area-inset-bottom)] text-ui ${TONES[tone]}`}>
            <div className="flex min-h-15.5 items-center gap-2.5 py-2 pr-2 pl-4 @min-[40em]:gap-3.5 @min-[40em]:pr-7 @min-[40em]:pl-10">
                <Icon name={icon} className="hidden size-5.75! @min-[20em]:block" />
                {/* Try Again drops under the words when they need the room; × stays at the end. */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    <p className="min-w-0 flex-[1_1_9.5em] @min-[40em]:flex @min-[40em]:items-baseline @min-[40em]:gap-3.5">
                        <b className="block whitespace-nowrap type-status">{title}</b> <span className="page-bar-rest text-quiet">{children}</span>
                    </p>
                    {retry && (
                        <TryAgainButton
                            isBusy={retry.isBusy}
                            onTryAgain={retry.onRetry}
                            className="border-on-field! bg-on-field! px-3.5! py-2! text-on-ink! @min-[40em]:px-5!"
                        />
                    )}
                </div>
                {onClose && (
                    <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 flex-none place-items-center rounded-toggle transition-colors duration-150 hover:bg-on-field/8">
                        <Icon name="close" />
                    </button>
                )}
            </div>
        </section>
    );
}
