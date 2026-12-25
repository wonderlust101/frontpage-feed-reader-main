// The lemon marker on a headline's key words. Errors have none: their red label already leads.

import type { ReactNode } from 'react';

// Each line of a highlight that wraps gets its own whole marker.
export function Highlight({ children }: { children: ReactNode }) {
    return <span className="rounded-tag bg-field-lemon box-decoration-clone px-[0.22em] pb-[0.06em] text-on-field [forced-color-adjust:none]">{children}</span>;
}
