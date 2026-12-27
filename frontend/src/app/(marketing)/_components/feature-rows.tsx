'use client';

// The rows, each caught for a moment as it fills a desktop screen (use-row-catch.ts).

import type { ReactNode } from 'react';
import { useRowCatch } from '../_hooks/use-row-catch';

export function FeatureRows({ children }: { children: ReactNode }) {
    const ref = useRowCatch<HTMLDivElement>();

    return (
        <div ref={ref} className="landing-feature-rows">
            {children}
        </div>
    );
}
