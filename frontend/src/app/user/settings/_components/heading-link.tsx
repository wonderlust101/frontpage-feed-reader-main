'use client';

// A link that leaves the screen when it is followed (a home tile, the phone bar's way back), so focus goes on to the new
// page's heading rather than being lost; the sidebar's rows stay on screen and keep it, as category rows do.

import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { focusPageHeading } from '../../_lib/focus-page-heading';

export function HeadingLink({ href, className, children }: { href: Route; className?: string; children: ReactNode }) {
    return (
        <Link href={href} onNavigate={() => focusPageHeading({ href })} className={className}>
            {children}
        </Link>
    );
}
