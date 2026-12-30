'use client';

// Every page change in the reader: the page arrives with motion (page-arrival) while the header and sidebar hold still.
// Never keyed by the path: Next keeps the last pages, hidden, and a key would build each one again as the reader moves on.

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { endOpening, isGrowing } from '@/features/welcome/front-page-opening';
import { arrivalOf } from './_lib/page-arrival';

// The page on screen and the one before it, set only in the browser (an effect): a server render never sees them, so the
// first page of a visit arrives still and hydration matches. A page can mount again for the path already on screen (Next
// does, switching fast between two pages), so that one arrives from the page before, as the first mount did.
let shownPath: string | null = null;
let pathBefore: string | null = null;

// Decided once as the page shows, so a later render can't stop the arrival halfway. It plays once the page has something
// to show: Next draws a page's frame first and streams its content in after, and an arrival played on the empty frame
// would be over before anything showed. As the content lands, before it is painted, the page is held unseen (hold) for
// that first frame, the costly one that lays it out: the arrival starts on the frame after, or a slow machine would paint
// it half over. Content that lands later still, in a skeleton's place (one marked data-skeleton), fades in on its own
// (data-lands), or it would pop in.
export default function AppTemplate({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const pageRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (shownPath === pathname)
            return;

        pathBefore = shownPath;
        shownPath = pathname;
        endOpening();
    }, [pathname]);

    useLayoutEffect(() => {
        const page = pageRef.current;

        if (!page)
            return;

        // The small front page growing into the real one is its arrival.
        const arrival = isGrowing() ? 'none' : arrivalOf(shownPath === pathname ? pathBefore : shownPath, pathname);
        let frame = 0;

        // What faded in on an earlier visit would again, as an animation starts over on what was hidden.
        for (const landed of page.querySelectorAll<HTMLElement>('[data-lands]'))
            delete landed.dataset.lands;

        const play = (): boolean => {
            // The frame (a page's outer box) holding anything at all, a skeleton included. React hides a page kept beside it so.
            const isFilled = [...page.children].some((box) => box.firstElementChild && !(box instanceof HTMLElement && box.style.display === 'none'));

            if (!isFilled)
                return false;

            page.dataset.arrival = 'hold';
            // The second frame: the first callback runs before the held frame is painted.
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(() => {
                    page.dataset.arrival = arrival;
                });
            });

            return true;
        };

        // The first page of a visit holds still, though content on it still fades in over its skeleton.
        let played = arrival === 'none' || play();
        const observer = new MutationObserver((records) => {
            played = played || play();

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

        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
            page.dataset.arrival = 'none';

            // Left open, a menu would be open again as the page comes back.
            for (const menu of page.querySelectorAll<HTMLElement>(':popover-open'))
                menu.hidePopover();
        };
    }, [pathname]);

    return (
        <div
            ref={pageRef}
            data-arrival="none"
            onAnimationEnd={(event) => {
                // Over with the page's own move, not one inside it: what shows on the page later isn't part of it.
                if (event.target === event.currentTarget)
                    event.currentTarget.dataset.arrival = 'none';
            }}
            className="page-arrival"
        >
            {children}
        </div>
    );
}

// Or an error card, whose Try Again worked.
function isSkeleton(node: Node): boolean {
    return node instanceof HTMLElement && (node.hasAttribute('data-skeleton') || node.hasAttribute('data-load-error'));
}
