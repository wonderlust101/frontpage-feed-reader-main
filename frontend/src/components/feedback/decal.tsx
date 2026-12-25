// One big round or square sticker with an icon, placed and sized by its classes. It drifts a little while the pointer is over
// its `sticker-field`. Decoration.

import type { CSSProperties } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';

interface DecalProps {
    field: string;
    // None: a plain strip of colour.
    icon?: IconName;
    tilt: number;
    drift: [string, string];
    className: string;
}

export const field = (name: string) => `var(--color-field-${name})`;

export function Decal({ field: fill, icon, tilt, drift, className }: DecalProps) {
    const style = { '--sticker-fill': fill, '--sticker-tilt': `${tilt}deg`, '--sticker-dx': drift[0], '--sticker-dy': drift[1], '--sticker-order': 0 } satisfies CSSProperties;

    return (
        <span aria-hidden="true" className={`sticker grid place-items-center ${className}`} style={style}>
            {icon && <Icon name={icon} className="size-[48%]!" />}
        </span>
    );
}
