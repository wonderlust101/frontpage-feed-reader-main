'use client';

// Every page change under /user: the page arrives with motion (page-arrival) while the header and sidebar hold still.
// Keyed by the path, since Next remounts a template only when the segment right under /user changes.

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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

// Decided once as the page mounts, so a later render can't stop the arrival halfway. It plays once the page has something
// to show: Next draws a page's frame first and streams its content in after, and an arrival played on the empty frame
// would be over before anything showed. The attribute is set as the content lands, before it is painted. Content that
// lands later still, in a skeleton's place (one marked data-skeleton), fades in on its own (data-lands), or it would pop in.
function PageArrival({ pathname, children }: { pathname: string; children: ReactNode }) {
    const [arrival] = useState(() => arrivalOf(lastPath, pathname));
    const pageRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        lastPath = pathname;
    }, [pathname]);

    useLayoutEffect(() => {
        const page = pageRef.current;

        if (!page)
            return;

        // The frame (a page's outer box) holding anything at all, a skeleton included.
        function play(): boolean {
            if (!page?.querySelector(':scope > * > *'))
                return false;

            page.dataset.arrival = arrival;

            return true;
        }

        // The first page of a visit holds still, though content on it still fades in over its skeleton.
        let played = arrival === 'none' || play();
        const observer = new MutationObserver((records) => {
            played ||= play();

            const swapped = new Set(records.filter((record) => [...record.removedNodes].some(isSkeleton)).map((record) => record.target));
            const landed = records
                .filter((record) => swapped.has(record.target))
                .flatMap((record) => [...record.addedNodes].filter((node) => node instanceof HTMLElement));
            // Only the parts marked to (data-lands-part) where the skeleton already showed the rest in place: an article's body.
            const parts = landed.flatMap((node) => [...node.querySelectorAll<HTMLElement>('[data-lands-part]')]);

            for (const node of parts.length ? parts : landed)
                node.dataset.lands = '';
        });

        observer.observe(page, { childList: true, subtree: true });

        return () => observer.disconnect();
    }, [arrival]);

    return (
        <div ref={pageRef} data-arrival="none" className="page-arrival">
            {children}
        </div>
    );
}

function isSkeleton(node: Node): boolean {
    return node instanceof HTMLElement && node.hasAttribute('data-skeleton');
}
