'use client';

// The sidebar (lg up), a labelled landmark: the toggle and an `action` (Add feed) on its first row, then the list. Closed,
// a rail: the toggle in the same place and the places to go (RailNav); the width animates, the inner column keeps its own.

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { DESKTOP } from '@/lib/breakpoints';
import { firstLetter } from '@/lib/first-letter';
import { HOME_NAME } from '@/lib/home-name';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import type { RailPlace } from '../nav-entries';
import { useShell, type ShellData } from '../shell-context';
import { ShellPreviews } from './shell-previews';
import { SidebarToggle } from './sidebar-toggle';

export function ShellSidebar({ id, action, className = '' }: { id: string; action?: ReactNode; className?: string }) {
    const { previews, nav, foot, homeHref, categories, place, rail } = useShell();
    // Settings gives its own places; otherwise All Items and the categories, once there are any.
    const allItems: RailPlace = { href: homeHref, name: HOME_NAME, color: 'var(--color-field-lemon)', icon: 'all-items' };
    const railPlaces = rail ?? (categories.length > 0 ? { label: 'Lists', places: [allItems, ...categories], current: place.category } : null);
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
            {isDesktop && railPlaces && <RailNav {...railPlaces} />}
        </aside>
    );
}

// The closed rail's way around: All Items and each category (Settings' pages in Settings) as 40px links under the
// toggle, the current one tinted in its colour as its row is (outlined in forced colors). A category shows its initial
// on its colour, so colour is never the only cue; its name shows beside it on hover and keyboard focus, as the toggle's
// hint does, fixed so the rail's scroll never clips it (WCAG 1.4.13: the pointer can rest on it, Escape hides it). Over
// the hidden list, which keeps its scroll.
function RailNav({ label, back, places, current }: NonNullable<ShellData['rail']>) {
    const [hint, setHint] = useState<{ name: string; top: number; left: number } | null>(null);
    const hintRef = useRef<HTMLSpanElement>(null);

    function showHint(event: { currentTarget: HTMLElement }, name: string) {
        const box = event.currentTarget.getBoundingClientRect();

        setHint({ name, top: box.top + box.height / 2, left: box.right });
    }

    // Moving from a link onto its hint keeps it; leaving both hides it.
    function leave(event: { relatedTarget: EventTarget | null }) {
        if (!(event.relatedTarget instanceof Node && hintRef.current?.contains(event.relatedTarget)))
            setHint(null);
    }

    useEffect(() => {
        if (!hint)
            return;

        function dismiss(event: KeyboardEvent) {
            if (event.key === 'Escape')
                setHint(null);
        }

        window.addEventListener('keydown', dismiss);

        return () => window.removeEventListener('keydown', dismiss);
    }, [hint]);

    // One place: its icon (or its initial on its colour), tinted when current.
    function railLink(place: RailPlace) {
        const isCurrent = place.href === current;

        return (
            <Link
                key={place.href}
                href={place.href}
                aria-label={place.name}
                aria-current={isCurrent ? 'page' : undefined}
                onMouseEnter={(event) => showHint(event, place.name)}
                onFocus={(event) => showHint(event, place.name)}
                onMouseLeave={leave}
                onBlur={() => setHint(null)}
                style={{ '--row-field': place.color }}
                className={`grid size-10 flex-none place-items-center rounded-toggle text-ink-2 hover:bg-ink/8 hover:text-ink ${isCurrent ? 'nav-current text-ink forced-colors:outline-2 forced-colors:outline-[Highlight]' : ''}`}
            >
                {place.icon ? (
                    <Icon name={place.icon} />
                ) : (
                    <span aria-hidden="true" className="field-dot fill-edge grid size-5 place-items-center rounded-full font-display text-meta leading-none font-bold text-on-field" style={{ background: place.color }}>
                        {firstLetter(place.name)}
                    </span>
                )}
            </Link>
        );
    }

    return (
        <nav aria-label={label} onScroll={() => setHint(null)} className="absolute inset-x-0 top-16 bottom-0 hidden flex-col items-center gap-1 overflow-y-auto pt-2 pb-5 sidebar-collapsed:flex">
            {back && (
                <>
                    {railLink(back)}
                    <span aria-hidden="true" className="my-1 h-px w-6 flex-none bg-edge" />
                </>
            )}
            {places.map(railLink)}
            {hint && (
                // Its 8px left padding bridges the gap from the link, so the pointer can move onto the name.
                <span ref={hintRef} aria-hidden="true" style={{ top: hint.top, left: hint.left }} onMouseLeave={() => setHint(null)} className="fixed z-30 -translate-y-1/2 pl-2">
                    <span className="block rounded-toggle border border-transparent bg-on-field px-2.5 py-1.5 text-meta font-semibold whitespace-nowrap text-on-ink">{hint.name}</span>
                </span>
            )}
        </nav>
    );
}
