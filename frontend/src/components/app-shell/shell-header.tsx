'use client';

// The sticky header, the page's one banner: the drawer's menu button (below lg) or the sidebar toggle, the logo, the
// section tabs and the current category, then search and the `end` slot (the account, or a guest's sign-in links).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { CategoryTag } from '@/components/ui/tags';
import { shellCrumb, showsSectionTabs, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { SearchPalette } from './search-palette';
import type { SearchFn, SearchSource } from './search-results';
import { SidebarToggle } from './sidebar-toggle';
import { useShellPlace } from './use-shell-place';

type ShellHeaderProps = {
    homeHref: string;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    pinned?: ShellCategory[];
    sources?: SearchSource[];
    places?: ShellView[];
    panelId: string;
    drawer: ReactNode;
    end: ReactNode;
    search?: SearchFn;
};

export function ShellHeader({ homeHref, sections, previews, categories, pinned = [], sources, places = [], panelId, drawer, end, search }: ShellHeaderProps) {
    // A pinned feed's page is a place too, so its tag shows like a category's.
    const placeEntries = [...categories, ...pinned];
    const place = useShellPlace(homeHref, sections, placeEntries);
    const crumb = shellCrumb(place, homeHref, placeEntries);
    const currentCategoryHref = place.category !== homeHref ? place.category : null;
    const hasSectionTabs = showsSectionTabs(sections);
    // Without tabs, home is the sidebar's All items, so search names it that rather than "Feed".
    const goToSections = hasSectionTabs ? sections : sections.map((section) => (section.href === homeHref ? { ...section, label: 'All items' } : section));

    return (
        // From lg the items group by meaning: toggle and logo as a pair, room before where you are, the tools apart. On a
        // narrow screen with a large text setting it tightens, then wraps rather than pushing anything off-screen, and stops
        // being sticky (max-[20rem], in rem so it follows the text size) so it never holds a quarter of the screen.
        <header className="sticky top-0 z-20 flex max-[20rem]:static max-lg:[@media(max-height:24rem)]:static min-h-16 flex-wrap items-center gap-x-3 gap-y-2 border-b border-edge bg-panel px-3 py-2 max-[24.375rem]:gap-x-2 max-[24.375rem]:px-2 sm:gap-x-4 sm:px-5 lg:h-16 lg:flex-nowrap lg:pr-6 lg:pl-2.75 lg:py-0">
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
            {crumb && (
                <p title={crumb.name} className={`flex max-w-64 min-w-0 items-center gap-3 max-lg:hidden ${hasSectionTabs ? 'ml-1' : 'ml-6'}`}>
                    <span aria-hidden="true" className="h-6 w-px flex-none bg-edge" />
                    <span className="sr-only">Category: </span>
                    <CategoryTag name={crumb.name} field={{ color: crumb.color }} className="min-w-0 max-w-full" />
                </p>
            )}
            {/* Its own container, so the search button drops its label when the room left over is narrow. */}
            <div className="@container flex min-w-11 flex-1 justify-end lg:mr-2">
                <SearchPalette
                    views={[...goToSections, ...places, ...previews]}
                    categories={categories}
                    sources={sources}
                    search={search}
                    currentCategoryHref={currentCategoryHref}
                />
            </div>
            <div className="ml-auto flex">{end}</div>
        </header>
    );
}

// The current section is a containing place, not the page itself, so it is aria-current="true", never "page". It sits
// in a paper box, unlike the category's flat tag beside it.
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
