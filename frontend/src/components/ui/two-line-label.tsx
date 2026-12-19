// An item's label over a quiet second line in meta size: a button's hint (its description), a link's site.

import type { ReactNode } from 'react';

export function TwoLineLabel({ label, line, id, className }: { label: string; line: ReactNode; id?: string; className: string }) {
    return (
        <span className="min-w-0 flex-1 py-1.5 leading-snug">
            <span className="block">{label}</span>
            <span id={id} className={`block text-meta font-normal ${className}`}>
                {line}
            </span>
        </span>
    );
}
