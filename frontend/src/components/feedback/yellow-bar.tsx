// The yellow bar across the workspace's foot, for a warning about the whole page that may pass by itself: what is wrong,
// what the reader is looking at meanwhile (where there is room), Try Again and ×. Lemon and ink in both themes.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { TryAgainButton } from './try-again';

interface YellowBarProps {
    icon: IconName;
    title: string;
    children: ReactNode;
    isBusy: boolean;
    onTryAgain: () => void;
    onClose: () => void;
}

export function YellowBar({ icon, title, children, isBusy, onTryAgain, onClose }: YellowBarProps) {
    return (
        // The focus ring takes ink on Lemon, whatever the theme.
        <section
            data-yellow-bar
            aria-label={title}
            className="@container border-t-2 border-on-field bg-field-lemon pb-[env(safe-area-inset-bottom)] text-ui text-on-field [--color-focus-halo:var(--color-field-lemon)] [--color-focus:var(--color-on-field)]"
        >
            <div className="flex min-h-15.5 items-center gap-2 px-3 py-2 @min-[22em]:px-4 @min-[40em]:px-10">
                {/* The button drops under the words when they need the room; × stays at the end. */}
                <div className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1 @min-[22em]:gap-x-3 @min-[40em]:gap-x-5">
                    <p className="flex items-center gap-2 whitespace-nowrap @min-[40em]:gap-3">
                        <Icon name={icon} className="hidden size-5.75! @min-[22em]:block" />
                        <b className="type-status">{title}</b>
                    </p>
                    <p className="text-quiet @max-[40em]:sr-only">{children}</p>
                    <TryAgainButton
                        isBusy={isBusy}
                        onTryAgain={onTryAgain}
                        className="border-on-field! bg-on-field! px-3.5! py-2! text-on-ink! @min-[40em]:px-5!"
                    />
                </div>
                <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 flex-none place-items-center rounded-toggle transition-colors duration-150 hover:bg-on-field/8">
                    <Icon name="close" />
                </button>
            </div>
        </section>
    );
}
