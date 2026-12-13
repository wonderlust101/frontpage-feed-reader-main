'use client';

// Every page change under /user: the page arrives with motion (page-arrival) while the header and sidebar hold still.
// Keyed by the path, since Next remounts a template only when the segment right under /user changes.

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { arrivalOf } from './_lib/page-arrival';

// The page shown before this one, set only in the browser (an effect): a server render never sees it, so the first page
// of a visit arrives still and hydration matches.
let lastPath: string | null = null;

export default function UserTemplate({ children }: { children: ReactNode }) {
    const pathname = usePathname();

    return (
        <PageArrival key={pathname} pathname={pathname}>
            {children}
        </PageArrival>
    );
}

// Decided once as the page mounts, so a later render can't stop the arrival halfway.
function PageArrival({ pathname, children }: { pathname: string; children: ReactNode }) {
    const [arrival] = useState(() => arrivalOf(lastPath, pathname));

    useEffect(() => {
        lastPath = pathname;
    }, [pathname]);

    return (
        <div data-arrival={arrival} className="page-arrival">
            {children}
        </div>
    );
}
