'use client';

// The sidebar (lg up), a labelled landmark: the toggle and an `action` (Add feed) on its first row, then the list. Closed,
// it is a rail holding the toggle in the same place; the width animates while the inner column keeps its own.

import { useEffect, useRef, type ReactNode } from 'react';
import { DESKTOP } from '@/lib/breakpoints';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useShell } from '../shell-context';
import { ShellPreviews } from './shell-previews';
import { SidebarToggle } from './sidebar-toggle';

export function ShellSidebar({ id, action, className = '' }: { id: string; action?: ReactNode; className?: string }) {
    const { previews, nav, foot } = useShell();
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

    return (
        <aside
            id={id}
            onFocus={() => (hasFocus.current = true)}
            onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
                    hasFocus.current = false;
            }}
            aria-label="Sidebar"
            // Closed, what is hidden goes at once and the rail lets the toggle's hint out to the right, over the reader's dock;
            // opening, the width grows and clips the list as it is revealed.
            className={`w-sidebar flex-none flex-col overflow-hidden border-r border-edge bg-panel transition-[width] duration-200 ease-out sidebar-collapsed:z-15 sidebar-collapsed:w-14 sidebar-collapsed:overflow-visible ${className}`}
        >
            {/* 64px, so the 44px Add feed has 10px above and below it and room from the list. */}
            <div className="flex h-16 w-sidebar flex-none items-center gap-3 px-2.5">
                <SidebarToggle panelId={id} />
                {action && <div className="flex min-w-0 flex-1 sidebar-collapsed:invisible">{action}</div>}
            </div>
            <div className="flex min-h-0 w-sidebar flex-1 flex-col gap-6 overflow-y-auto px-2.5 pt-2 pb-5 sidebar-collapsed:invisible">
                {isDesktop && nav}
                <ShellPreviews previews={previews} opens="beside" />
                {foot && <div className="mt-auto border-t border-edge pt-2">{foot}</div>}
            </div>
        </aside>
    );
}
