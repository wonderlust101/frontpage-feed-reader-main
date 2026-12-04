// The app shell around /guest and /user: a sticky header over the sidebar and the workspace, with a drawer below lg.
// Feature-agnostic: sections, previews, categories and sources are plain data; `account` is the drawer's account row and
// `headerEnd` the header's end, so each shell decides what shows where. `nav` takes the category list's place in the
// sidebar and drawer (Settings), `foot` sits at their foot, and `places` join the search's Go to list. `markPlace={false}`
// skips the URL (a fallback).

import type { Route } from 'next';
import type { ReactNode } from 'react';
import { SkipLink } from '@/components/ui/skip-link';
import type { PanelSlots, RowMenu } from './category-list';
import type { ShellCategory, ShellPreview, ShellView } from './nav-entries';
import type { SearchSource } from './search-results';
import { ShellDrawer } from './shell-drawer';
import { ShellHeader } from './shell-header';
import { ShellNav } from './shell-nav';
import { ShellSidebar } from './shell-sidebar';
import { ShellToast, ShellToastHost, type ShellToastElement } from './shell-toast';
import { ShellPathname } from './use-shell-place';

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
    places?: ShellView[];
    // null while no toast shows; left out, the shell has no toast region.
    toast?: ShellToastElement | null;
    // What a screen reader hears of a change that has no toast (or ends one), read from beside the toast.
    announcement?: string;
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
                homeHref={homeHref}
                sections={sections}
                previews={previews}
                categories={categories}
                pinned={pinned}
                sources={sources}
                places={places}
                panelId={SIDEBAR_ID}
                end={headerEnd}
                drawer={
                    <ShellDrawer>
                        <ShellNav
                            homeHref={homeHref}
                            sections={sections}
                            previews={previews}
                            categories={categories}
                            pinned={pinned}
                            account={account}
                            rowMenu={rowMenu}
                            panel={panel}
                            nav={nav}
                            foot={foot}
                        />
                    </ShellDrawer>
                }
            />
            <div className="flex flex-1">
                <ShellSidebar
                    id={SIDEBAR_ID}
                    homeHref={homeHref}
                    sections={sections}
                    previews={previews}
                    categories={categories}
                    pinned={pinned}
                    rowMenu={rowMenu}
                    panel={panel}
                    nav={nav}
                    foot={foot}
                    className="sticky top-16 hidden h-[calc(100dvh-var(--spacing)*16)] lg:block"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                    <main id="main" tabIndex={-1} className="min-w-0 flex-1">
                        {children}
                    </main>
                    {toast !== undefined && <ShellToast toast={toast} announcement={announcement} />}
                </div>
            </div>
        </div>
    );

    return <ShellToastHost>{markPlace ? <ShellPathname>{shell}</ShellPathname> : shell}</ShellToastHost>;
}
