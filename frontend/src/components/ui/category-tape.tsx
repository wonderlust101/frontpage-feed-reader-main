// A category's name on tape in its own color, a little askew; plain grey tape for one without a color.

import type { ReactNode } from 'react';

// `color`: a CSS color, null for none.
export function CategoryTape({ color, children }: { color: string | null; children: ReactNode }) {
    return (
        <span className="lib-tape" data-plain={color ? undefined : ''} style={color ? { '--tape': color } : undefined}>
            {children}
        </span>
    );
}
