// The shell around the reader and guest pages: a sticky header over the sidebar and workspace, with a drawer below lg. It takes
// plain data and regions (`account`, `headerEnd`, `sidebarAction`, `nav`, `foot`, `rail`), so each shell decides what shows where.

import type { Route } from 'next';
import type { ReactNode } from 'react';
import { SkipLink } from '@/components/ui/skip-link';
import type { ShellCategory, ShellPreview, ShellView } from './nav-entries';
import type { SearchNotice } from './search/search-palette';
import type { DiscoverSearch, SearchSource, ShellCommand } from './search/search-results';
import { ShellPathname, ShellProvider, type ShellData } from './shell-context';
import { ShellDrawer } from './sidebar/shell-drawer';
import { ShellHeader } from './shell-header';
import { ShellNav } from './sidebar/shell-nav';
import { ShellSidebar } from './sidebar/shell-sidebar';
import { ShellToastHost } from './shell-toast';

interface AppShellProps {
    homeHref: Route;
    sections: ShellView[];
    // The tabs whose room the header keeps for a visitor without them (see ShellHeader).
    tabRoom?: ShellView[];
    // Draws the sidebar in its place, or nothing on a page with a list of its own there (Discover). The drawer keeps it.
    placeSidebar?: (sidebar: ReactNode) => ReactNode;
    // Where Skip to Content leads, on a page whose own list comes before its content.
    contentId?: string;
    previews?: ShellPreview[];
    categories?: ShellCategory[];
    // Pinned categories and feeds, above the categories in the sidebar and the drawer (see CategoryList).
    pinned?: ShellCategory[];
    sources?: SearchSource[];
    // What the search couldn't look through (a list that didn't load).
    searchNotice?: SearchNotice;
    account: ReactNode;
    headerEnd: ReactNode;
    // Beside the sidebar's toggle, on its first row (the reader's Add feed).
    sidebarAction?: ReactNode;
    // What the sidebar and the drawer list (see ShellData).
    nav: ReactNode;
    foot?: ReactNode;
    // The rail's places in place of All Items and the categories (see ShellData).
    rail?: ShellData['rail'];
    // More entries for the search's Go to list (Settings, for a reader), and things it can do (Add feed).
    places?: ShellView[];
    commands?: ShellCommand[];
    // What search finds beyond the reader's own (see DiscoverSearch).
    discover?: DiscoverSearch;
    // Called with a page's href after search opens it.
    onJump?: (href: string) => void;
    // The toast and what a screen reader hears (ShellToast), under the page; left out, the shell has none.
    feedback?: ReactNode;
    children: ReactNode;
}

const SIDEBAR_ID = 'shell-sidebar';

const inPlace = (sidebar: ReactNode) => sidebar;

// The shell without reading the URL, so no row is marked as the page: for a fallback that mustn't suspend on it.
export function ShellFrame({
    homeHref,
    sections,
    tabRoom,
    placeSidebar = inPlace,
    contentId = 'main',
    previews = [],
    categories = [],
    pinned = [],
    sources,
    searchNotice,
    account,
    headerEnd,
    sidebarAction,
    nav,
    foot,
    rail,
    places = [],
    commands,
    discover,
    onJump,
    feedback,
    children,
}: AppShellProps) {
    const shell = (
        <div className="flex flex-1 flex-col bg-workspace">
            <SkipLink href={`#${contentId}`} className="focus:top-3 focus:left-3">
                Skip to Content
            </SkipLink>
            <SkipLink href="#shell-search" className="focus:top-3 focus:left-3">
                Skip to Search
            </SkipLink>
            <ShellHeader
                sources={sources}
                searchNotice={searchNotice}
                places={places}
                commands={commands}
                discover={discover}
                onJump={onJump}
                end={headerEnd}
                tabRoom={tabRoom}
                drawer={
                    <ShellDrawer>
                        <ShellNav account={account} />
                    </ShellDrawer>
                }
            />
            <div className="flex flex-1">
                {placeSidebar(<ShellSidebar id={SIDEBAR_ID} action={sidebarAction} className="sticky top-16 hidden h-[calc(100dvh-var(--spacing)*16)] lg:flex" />)}
                <div className="flex min-w-0 flex-1 flex-col">
                    <main id="main" tabIndex={-1} className="min-w-0 flex-1">
                        {children}
                    </main>
                    {feedback}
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
            nav={nav}
            foot={foot}
            rail={rail}
        >
            {shell}
        </ShellProvider>
    );

    return <ShellToastHost>{provided}</ShellToastHost>;
}

// The shell marking the page it is on, read from the URL.
export function AppShell(props: AppShellProps) {
    return (
        <ShellPathname>
            <ShellFrame {...props} />
        </ShellPathname>
    );
}
