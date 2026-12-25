// One pill for a small success or a wait (Copied, Saved, Not saved), stamping on as it appears: an outline tilted -2°, with a
// 20px disc for its mark. Hidden from assistive tech, so its words are said beside it.

import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon';

interface StatusPillProps {
    // No icon, no disc: a quiet pill of words alone, on a dashed edge (Not saved).
    icon?: IconName;
    // The disc's fill: a field.
    disc?: string;
    children: ReactNode;
    className?: string;
}

export function StatusPill({ icon, disc, children, className = '' }: StatusPillProps) {
    return (
        <span
            aria-hidden="true"
            className={`status-pill pointer-events-none inline-flex max-w-full min-w-0 -rotate-2 items-center gap-1.5 rounded-full border-[1.5px] py-0.5 pr-2.5 text-meta font-semibold ${icon ? 'border-ink pl-0.5 text-ink' : 'border-dashed border-ink-2 pl-2.5 text-ink-2'} ${className}`}
        >
            {icon && (
                <span
                    className="grid size-5 flex-none place-items-center rounded-full border-[1.5px] border-on-field text-on-field [forced-color-adjust:none] forced-colors:border-[CanvasText]"
                    style={{ background: disc }}
                >
                    <Icon name={icon} size="inline" className="size-3.5" />
                </span>
            )}
            <span className="min-w-0 truncate">{children}</span>
        </span>
    );
}
