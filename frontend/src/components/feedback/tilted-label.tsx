// The tilted word on a state: red when something failed, lemon for a warning, amber words with no fill for a small one we
// handle ourselves, green once it works again. It sits half over its card's edge, or on a line of its own without a card.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';

type LabelTone = 'error' | 'warning' | 'quiet' | 'success';

type LabelSize = 'regular' | 'small';

interface TiltedLabelProps {
    tone?: LabelTone;
    size?: LabelSize;
    icon?: IconName;
    children: ReactNode;
    className?: string;
}

// Red's and green's edge and slab turn brighter in dark mode, where the fill alone would sink into the page.
const TONES: Record<LabelTone, string> = {
    error: 'border-error bg-destructive text-on-ink shadow-[3px_3px_0_light-dark(var(--color-on-field),var(--color-error))]',
    warning: 'border-on-field bg-field-lemon text-on-field shadow-[3px_3px_0_var(--color-slab)]',
    quiet: 'border-control-edge bg-workspace text-warning shadow-[3px_3px_0_var(--color-slab)]',
    success: 'border-success bg-success-fill text-on-ink shadow-[3px_3px_0_light-dark(var(--color-on-field),var(--color-success))]',
};

const SIZES: Record<LabelSize, string> = {
    regular: 'gap-[0.45em] px-[0.9em] py-[0.35em] type-label',
    small: 'gap-[0.4em] px-[0.8em] py-[0.28em] font-display text-label-small leading-tight font-bold',
};

export function TiltedLabel({ tone = 'error', size = 'regular', icon = 'error', children, className = '' }: TiltedLabelProps) {
    return (
        <span className={`inline-flex -rotate-4 items-center rounded-full border-2 whitespace-nowrap ${TONES[tone]} ${SIZES[size]} ${className}`}>
            <Icon name={icon} className="size-[1.2em]" />
            {children}
        </span>
    );
}
