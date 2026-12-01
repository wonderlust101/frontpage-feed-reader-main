'use client';

// The sidebar (lg up), sticky under the header: the categories (or `nav` in their place), then what an account adds,
// and `foot` ruled off at the bottom. It is a labelled landmark, so the foot's Settings row is reachable by landmark
// too. Collapsing animates its width while the inner column keeps its own, so nothing reflows.

import type { ReactNode } from 'react';
import { CategoryList, type PanelSlots, type RowMenu } from './category-list';
import { shellEntries, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { ShellPreviews } from './shell-previews';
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

    return (
        <aside
            id={id}
            aria-label="Sidebar"
            className={`w-sidebar flex-none overflow-hidden border-r border-edge bg-panel transition-[width,visibility] duration-200 ease-out sidebar-collapsed:invisible sidebar-collapsed:w-0 ${className}`}
        >
            <div className="flex h-full w-sidebar scroll-pb-12 flex-col gap-6 overflow-y-auto px-2.5 pt-5 pb-5">
                {nav ?? (
                    <CategoryList homeHref={homeHref} categories={categories} pinned={pinned} currentHref={place.category} rowMenu={rowMenu} panel={panel} />
                )}
                <ShellPreviews previews={previews} opens="beside" />
                {foot && <div className="mt-auto border-t border-edge pt-2">{foot}</div>}
            </div>
        </aside>
    );
}
