'use client';

// The sidebar (lg up), sticky under the header: the categories (or `nav` in their place), then what an account adds,
// and `foot` ruled off at the bottom. It is a labelled landmark, so the foot's Settings row is reachable by landmark
// too. Collapsing animates its width while the inner column keeps its own, so nothing reflows.

import { useSyncExternalStore, type ReactNode } from 'react';
import { CategoryList, type PanelSlots, type RowMenu } from './category-list';
import { shellEntries, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { ShellPreviews } from './shell-previews';
import { DESKTOP } from './sidebar-toggle';
import { useShellPlace } from './use-shell-place';

type ShellSidebarProps = {
    id: string;
    homeHref: string;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    pinned?: ShellCategory[];
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    nav?: ReactNode;
    foot?: ReactNode;
    className?: string;
};

export function ShellSidebar({ id, homeHref, sections, previews, categories, pinned = [], rowMenu, panel, nav, foot, className = '' }: ShellSidebarProps) {
    const place = useShellPlace(homeHref, sections, shellEntries(categories, pinned));
    // Below lg the sidebar is hidden and the drawer draws the list, so drawing it here too would double every change's
    // work on the slowest devices. The server draws it (wide screens show it at once); a phone drops it once hydrated.
    const isDesktop = useSyncExternalStore(subscribeToDesktop, isDesktopNow, () => true);
    const list = <CategoryList homeHref={homeHref} categories={categories} pinned={pinned} currentHref={place.category} rowMenu={rowMenu} panel={panel} />;

    return (
        <aside
            id={id}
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

function subscribeToDesktop(onChange: () => void) {
    const query = matchMedia(DESKTOP);

    query.addEventListener('change', onChange);

    return () => query.removeEventListener('change', onChange);
}

function isDesktopNow(): boolean {
    return matchMedia(DESKTOP).matches;
}
