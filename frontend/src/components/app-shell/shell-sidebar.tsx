'use client';

// A grid, so the account sits at the rail's foot yet comes after the categories in the tab order.

import type { ReactNode } from 'react';
import type { PanelSlots, RowMenu } from './category-list';
import type { ShellCategory, ShellView } from './nav-entries';
import { ShellPanel } from './shell-panel';
import { ShellRail } from './shell-rail';
import { useShellPlace } from './use-shell-place';

type ShellSidebarProps = {
    homeHref: string;
    views: ShellView[];
    categories: ShellCategory[];
    panelId: string;
    account: ReactNode;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    className?: string;
};

export function ShellSidebar({ homeHref, views, categories, panelId, account, rowMenu, panel, className = '' }: ShellSidebarProps) {
    const place = useShellPlace(homeHref, views, categories);

    return (
        <div className={`grid-cols-[4rem_auto] grid-rows-[1fr_auto] ${className}`}>
            <ShellRail homeHref={homeHref} views={views} currentView={place.view} panelId={panelId} />
            <div className="col-start-2 row-span-2 row-start-1 flex">
                <ShellPanel id={panelId} homeHref={homeHref} categories={categories} currentHref={place.category} rowMenu={rowMenu} panel={panel} />
            </div>
            <div className="col-start-1 row-start-2 flex justify-center bg-rail pt-2 pb-3">{account}</div>
        </div>
    );
}
