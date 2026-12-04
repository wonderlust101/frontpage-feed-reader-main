'use client';

// The sidebar (lg up), a labelled landmark, so its foot's Settings row is reachable by landmark too. Collapsing animates
// its width while the inner column keeps its own, so nothing reflows.

import { useEffect, useRef } from 'react';
import { DESKTOP } from '@/lib/breakpoints';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { CategoryList } from '../category-list/category-list';
import { useShell } from '../shell-context';
import { ShellPreviews } from './shell-previews';

export function ShellSidebar({ id, className = '' }: { id: string; className?: string }) {
    const { homeHref, previews, categories, pinned, rowMenu, panel, nav, foot, place } = useShell();
    // Below lg the sidebar is hidden and the drawer draws the list, so drawing it here too would double every change's
    // work on the slowest devices. The server draws it (wide screens show it at once); a phone drops it once hydrated.
    const isDesktop = useMediaQuery(DESKTOP, true);
    // Whether focus is in the sidebar: kept as it moves, since by the time the screen's change is heard the list (and the
    // focus with it) may be gone. Focus leaving for somewhere else clears it; a removed row takes it nowhere, so doesn't.
    const hasFocus = useRef(false);

    // Focus in the list (a row, its menu, a form) as the screen narrows past lg would go with it: it goes to the menu
    // button that opens the list in the drawer.
    useEffect(() => {
        const desktop = matchMedia(DESKTOP);

        function handOff() {
            if (desktop.matches || !hasFocus.current)
                return;

            hasFocus.current = false;
            requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-drawer-open]')?.focus());
        }

        desktop.addEventListener('change', handOff);

        return () => desktop.removeEventListener('change', handOff);
    }, []);

    const list = <CategoryList homeHref={homeHref} categories={categories} pinned={pinned} currentHref={place.category} rowMenu={rowMenu} panel={panel} />;

    return (
        <aside
            id={id}
            onFocus={() => (hasFocus.current = true)}
            onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
                    hasFocus.current = false;
            }}
            aria-label="Sidebar"
            className={`w-sidebar flex-none overflow-hidden border-r border-edge bg-panel transition-[width,visibility] duration-200 ease-out sidebar-collapsed:invisible sidebar-collapsed:w-0 ${className}`}
        >
            <div className="flex h-full w-sidebar flex-col gap-6 overflow-y-auto px-2.5 pt-5 pb-5">
                {nav ?? (isDesktop && list)}
                <ShellPreviews previews={previews} opens="beside" />
                {foot && <div className="mt-auto border-t border-edge pt-2">{foot}</div>}
            </div>
        </aside>
    );
}
