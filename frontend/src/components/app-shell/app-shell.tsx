// The shell around /guest and /user: a sticky header over the sidebar and workspace, with a drawer below lg. It takes
// plain data and slots (`account`, `headerEnd`, `nav`, `foot`), so each shell decides what shows where.

import type { Route } from 'next';
import type { ReactNode } from 'react';
import { SkipLink } from '@/components/ui/skip-link';
import type { PanelSlots, RowMenu } from './category-list/category-list';
import type { ShellCategory, ShellPreview, ShellView } from './nav-entries';
import type { SearchSource } from './search/search-results';
import { ShellPathname, ShellProvider } from './shell-context';
import { ShellDrawer } from './sidebar/shell-drawer';
import { ShellHeader } from './shell-header';
import { ShellNav } from './sidebar/shell-nav';
import { ShellSidebar } from './sidebar/shell-sidebar';
import { ShellToast, ShellToastHost, type ShellToastElement } from './shell-toast';

interface AppShellProps {
    homeHref: Route;
    sections: ShellView[];
    previews?: ShellPreview[];
    categories?: ShellCategory[];
    // Pinned categories and feeds, above the categories in the sidebar and the drawer (see CategoryList).
    pinned?: ShellCategory[];
    sources?: SearchSource[];
    account: ReactNode;
    headerEnd: ReactNode;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    nav?: ReactNode;
    foot?: ReactNode;
    // More entries for the search's Go to list (Settings, for a reader).
    places?: ShellView[];
    // null while no toast shows; left out, the shell has no toast region.
    toast?: ShellToastElement | null;
    // What a screen reader hears of a change that has no toast (or ends one), read from beside the toast.
    announcement?: string;
    // false: leave the URL unread, for a fallback shell that mustn't suspend.
    markPlace?: boolean;
    children: ReactNode;
}

const SIDEBAR_ID = 'shell-sidebar';

export function AppShell({
    homeHref,
    sections,
    previews = [],
    categories = [],
    pinned = [],
    sources,
    account,
    headerEnd,
    rowMenu,
    panel,
    nav,
    foot,
    places = [],
    toast,
    announcement,
    markPlace = true,
    children,
}: AppShellProps) {
    const shell = (
        <div className="flex flex-1 flex-col bg-workspace">
            <SkipLink href="#main" className="focus:top-3 focus:left-3">
                Skip to content
            </SkipLink>
            <SkipLink href="#shell-search" className="focus:top-3 focus:left-3">
                Skip to search
            </SkipLink>
            <ShellHeader
                sources={sources}
                places={places}
                panelId={SIDEBAR_ID}
                end={headerEnd}
                drawer={
                    <ShellDrawer>
                        <ShellNav account={account} />
                    </ShellDrawer>
                }
            />
            <div className="flex flex-1">
                <ShellSidebar id={SIDEBAR_ID} className="sticky top-16 hidden h-[calc(100dvh-var(--spacing)*16)] lg:block" />
                <div className="flex min-w-0 flex-1 flex-col">
                    <main id="main" tabIndex={-1} className="min-w-0 flex-1">
                        {children}
                    </main>
                    {toast !== undefined && <ShellToast toast={toast} announcement={announcement} />}
                </div>
            </div>
        </div>
    );

    const provided = (
        <ShellProvider
            homeHref={homeHref}
            sections={sections}
            previews={previews}
            categories={categories}
            pinned={pinned}
            rowMenu={rowMenu}
            panel={panel}
            nav={nav}
            foot={foot}
        >
            {shell}
        </ShellProvider>
    );

    return <ShellToastHost>{markPlace ? <ShellPathname>{provided}</ShellPathname> : provided}</ShellToastHost>;
}
