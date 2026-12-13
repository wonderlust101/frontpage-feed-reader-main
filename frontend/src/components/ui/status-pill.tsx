// One pill for every status sticker (All caught up, Copied, Missing, a feed's broken or quiet label): an outline tilted -2°
// with a 20px disc for its mark. Hidden from assistive tech and the pointer, so its words must also be said beside it.

import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon';

interface StatusPillProps {
    icon: IconName;
    // The disc's fill: a field, or paper for a status mark, which keeps its own red or amber.
    disc: string;
    children: ReactNode;
    className?: string;
}

// The marks that carry a status keep its colour; every other mark is on-field ink on its field.
const MARK_TONES: Partial<Record<IconName, string>> = { error: 'text-error', quiet: 'text-warning' };

export function StatusPill({ icon, disc, children, className = '' }: StatusPillProps) {
    return (
        <span
            aria-hidden="true"
            className={`pointer-events-none inline-flex max-w-full min-w-0 -rotate-2 items-center gap-1.5 rounded-full border-[1.5px] border-ink py-0.5 pr-2.5 pl-0.5 text-meta font-semibold text-ink ${className}`}
        >
            {/* The light theme's tokens, so a red or amber mark keeps its contrast on the paper disc in dark mode too. */}
            <span
                data-theme-scope="light"
                className={`grid size-5 flex-none place-items-center rounded-full border-[1.5px] border-on-field [forced-color-adjust:none] forced-colors:border-[CanvasText] ${MARK_TONES[icon] ?? 'text-on-field'}`}
                style={{ background: disc }}
            >
                <Icon name={icon} size="inline" className="size-3.5" />
            </span>
            <span className="min-w-0 truncate">{children}</span>
        </span>
    );
}
