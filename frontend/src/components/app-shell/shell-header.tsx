'use client';

// The sticky header, the page's one banner: the drawer's menu button (below lg) or the sidebar toggle, the logo, the
// section tabs, then search and the `end` slot (the account, or a guest's sign-in links).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { showsSectionTabs, type ShellView } from './nav-entries';
import { SearchPalette } from './search/search-palette';
import type { SearchFn, SearchSource, ShellCommand } from './search/search-results';
import { useShell } from './shell-context';
import { SidebarToggle } from './sidebar/sidebar-toggle';

interface ShellHeaderProps {
    sources?: SearchSource[];
    places?: ShellView[];
    commands?: ShellCommand[];
    panelId: string;
    drawer: ReactNode;
    end: ReactNode;
    search?: SearchFn;
    onJump?: (href: string) => void;
}

export function ShellHeader({ sources, places = [], commands, panelId, drawer, end, search, onJump }: ShellHeaderProps) {
    const { homeHref, sections, previews, categories, place } = useShell();
    const currentCategoryHref = place.category !== homeHref ? place.category : null;
    const hasSectionTabs = showsSectionTabs(sections);
    // Without tabs, home is the sidebar's All items, so search names it that rather than "Feed".
    const goToSections = hasSectionTabs ? sections : sections.map((section) => (section.href === homeHref ? { ...section, label: 'All items' } : section));

    return (
        // From lg the items group by meaning: toggle and logo as a pair, room before where you are, the tools apart. On a
        // narrow screen with a large text setting it tightens, then wraps rather than pushing anything off-screen, and stops
        // being sticky (max-[20rem], in rem so it follows the text size) so it never holds a quarter of the screen.
        <header className="shell-header sticky top-0 z-20 flex max-[20rem]:static max-lg:[@media(max-height:24rem)]:static min-h-(--shell-header-h) flex-wrap items-center gap-x-3 gap-y-2 border-b border-edge bg-panel px-3 py-2 max-[24.375rem]:gap-x-2 max-[24.375rem]:px-2 sm:gap-x-4 sm:px-5 lg:h-(--shell-header-h) lg:flex-nowrap lg:pr-6 lg:pl-2.75 lg:py-0">
            {drawer}
            <SidebarToggle panelId={panelId} />
            {/* Below 24.375rem (390px at the default text size) only the tile fits; the wordmark stays the link's name. */}
            <Link href={homeHref} className="flex min-h-11 flex-none items-center rounded-control lg:-ml-1">
                <Logo size="md" className="[&>span]:max-[24.375rem]:sr-only" />
            </Link>
            {hasSectionTabs && (
                <nav aria-label="Sections" className="ml-6 max-lg:hidden">
                    <ul className="flex items-center gap-1">
                        {sections.map((section) => (
                            <li key={section.label}>
                                <SectionTab section={section} isCurrent={section.href === place.section} />
                            </li>
                        ))}
                    </ul>
                </nav>
            )}
            {/* Its own container, so the search button drops its label when the room left over is narrow. */}
            <div className="@container flex min-w-11 flex-1 justify-end lg:mr-2">
                <SearchPalette
                    commands={commands}
                    views={[...goToSections, ...places, ...previews]}
                    categories={categories}
                    sources={sources}
                    search={search}
                    onJump={onJump}
                    currentCategoryHref={currentCategoryHref}
                />
            </div>
            <div className="ml-auto flex">{end}</div>
        </header>
    );
}

// The current section is a containing place, not the page itself, so it is aria-current="true", never "page". It sits
// in a paper box.
function SectionTab({ section, isCurrent }: { section: ShellView; isCurrent: boolean }) {
    const stateClasses = isCurrent ? 'section-current font-bold text-ink' : 'font-medium text-ink-2 hover:bg-ink/6 hover:text-ink';

    return (
        <Link
            href={section.href}
            aria-current={isCurrent ? 'true' : undefined}
            className={`flex min-h-10 items-center rounded-toggle px-3 text-ui transition-colors duration-150 ${stateClasses}`}
        >
            {section.label}
        </Link>
    );
}
