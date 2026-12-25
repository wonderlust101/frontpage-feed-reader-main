// The tilted word on a state ("Didn't Load"): red with the diamond when something failed. It sits half over its card's
// edge, or on a line of its own where there is no card.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

type LabelSize = 'regular' | 'small';

const SIZES: Record<LabelSize, string> = {
    regular: 'gap-[0.45em] px-[0.9em] py-[0.35em] type-label',
    small: 'gap-[0.4em] px-[0.8em] py-[0.28em] font-display text-label-small leading-tight font-bold',
};

// The edge and slab turn to the brighter red in dark mode, where the fill alone would sink into the page.
export function TiltedLabel({ size = 'regular', children, className = '' }: { size?: LabelSize; children: ReactNode; className?: string }) {
    return (
        <span
            className={`inline-flex -rotate-4 items-center rounded-full border-2 border-error bg-destructive whitespace-nowrap text-on-ink shadow-[3px_3px_0_light-dark(var(--color-on-field),var(--color-error))] ${SIZES[size]} ${className}`}
        >
            <Icon name="error" className="size-[1.2em]" />
            {children}
        </span>
    );
}
