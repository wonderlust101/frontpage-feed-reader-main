'use client';

// A menu's choices in a sheet (a page's layout): inline under their own visible label, where a submenu would hide them a
// step away. With a mouse, RowActions opens them as a submenu instead.

import { useId, type ReactNode } from 'react';

export function RowChoices({ label, children }: { label: string; children: ReactNode }) {
    const labelId = useId();

    return (
        <div role="group" aria-labelledby={labelId} className="flex flex-col">
            <p id={labelId} className="px-2.5 pt-1 pb-1.5 text-meta font-semibold wrap-anywhere text-muted">
                {label}
            </p>
            {children}
        </div>
    );
}
