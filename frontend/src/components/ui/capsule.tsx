// A filter that is on or off. A check shows when on, so the state never rests on color alone.

import type { ComponentProps, CSSProperties } from 'react';
import { CheckMark } from './check-mark';

type CapsuleProps = Omit<ComponentProps<'button'>, 'type' | 'role'> & {
    field: { color: string; onColor: string };
    on: boolean;
};

export function Capsule({ field, on, className = '', style, children, ...props }: CapsuleProps) {
    const capsuleColors: CSSProperties = { '--capsule-field': field.color, '--capsule-on': field.onColor, ...style };

    return (
        <button type="button" className={`capsule ${className}`} style={capsuleColors} aria-pressed={on} {...props}>
            <span className="capsule-mark" aria-hidden="true">
                <CheckMark width="14" height="14" />
            </span>
            {children}
        </button>
    );
}
