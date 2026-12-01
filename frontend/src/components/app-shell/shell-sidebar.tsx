'use client';

// The sidebar (lg up), sticky under the header: the categories, then what an account adds at its foot. Collapsing
// animates its width while the inner column keeps its own, so nothing reflows.

import { CategoryList, type PanelSlots, type RowMenu } from './category-list';
import type { ShellCategory, ShellPreview, ShellView } from './nav-entries';
import { ShellPreviews } from './shell-previews';
import { useShellPlace } from './use-shell-place';

type ShellSidebarProps = {
    id: string;
    homeHref: string;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    className?: string;
};

export function ShellSidebar({ id, homeHref, sections, previews, categories, rowMenu, panel, className = '' }: ShellSidebarProps) {
    const place = useShellPlace(homeHref, sections, categories);

    return (
        <div
            id={id}
            className={`w-sidebar flex-none overflow-hidden border-r border-edge bg-panel transition-[width,visibility] duration-200 ease-out sidebar-collapsed:invisible sidebar-collapsed:w-0 ${className}`}
        >
            <div className="flex h-full w-sidebar flex-col gap-6 overflow-y-auto px-2.5 pt-5 pb-5">
                <CategoryList homeHref={homeHref} categories={categories} currentHref={place.category} rowMenu={rowMenu} panel={panel} />
                <ShellPreviews previews={previews} opens="beside" />
            </div>
        </div>
    );
}
