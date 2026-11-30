// The app shell around /guest and /user: rail, category panel and workspace toolbar, with a drawer below lg.
// Feature-agnostic: views, categories and sources are plain data; layouts pass `account`, and optionally a `rowMenu`,
// `panel` slots and a `toast`. `markPlace={false}` renders it without reading the URL, for a loading fallback.

import type { ReactNode } from 'react';
import { SkipLink } from '@/components/ui/skip-link';
import type { ShellToastElement } from './shell-toast';
import type { PanelSlots, RowMenu } from './category-list';
import type { ShellCategory, ShellView } from './nav-entries';
import type { SearchSource } from './search-results';
import { ShellDrawer } from './shell-drawer';
import { ShellNav } from './shell-nav';
import { ShellSidebar } from './shell-sidebar';
import { ShellToast, ShellToastHost } from './shell-toast';
import { ShellToolbar } from './shell-toolbar';
import { ShellPathname } from './use-shell-place';

type AppShellProps = {
    homeHref: string;
    views: ShellView[];
    categories?: ShellCategory[];
    sources?: SearchSource[];
    account: ReactNode;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    // null while no toast shows; left out, the shell has no toast region.
    toast?: ShellToastElement | null;
    markPlace?: boolean;
    children: ReactNode;
};

const PANEL_ID = 'shell-categories';

export function AppShell({ homeHref, views, categories = [], sources, account, rowMenu, panel, toast, markPlace = true, children }: AppShellProps) {
    const shell = (
        <div className="flex flex-1 bg-workspace">
            <SkipLink href="#main" className="focus:top-3 focus:left-3">
                Skip to content
            </SkipLink>
            <SkipLink href="#shell-search" className="focus:top-3 focus:left-3">
                Skip to search
            </SkipLink>
            <ShellSidebar
                homeHref={homeHref}
                views={views}
                categories={categories}
                panelId={PANEL_ID}
                account={account}
                rowMenu={rowMenu}
                panel={panel}
                className="sticky top-0 hidden h-dvh flex-none lg:grid"
            />
            <div className="flex min-w-0 flex-1 flex-col">
                <ShellToolbar
                    homeHref={homeHref}
                    views={views}
                    categories={categories}
                    sources={sources}
                    drawer={
                        <ShellDrawer>
                            <ShellNav homeHref={homeHref} views={views} categories={categories} account={account} rowMenu={rowMenu} panel={panel} />
                        </ShellDrawer>
                    }
                />
                <main id="main" tabIndex={-1} className="min-w-0 flex-1">
                    {children}
                </main>
                {toast !== undefined && <ShellToast toast={toast} />}
            </div>
        </div>
    );

    return <ShellToastHost>{markPlace ? <ShellPathname>{shell}</ShellPathname> : shell}</ShellToastHost>;
}
