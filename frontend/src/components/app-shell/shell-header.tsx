'use client';

// The sticky header, the page's one banner: the drawer's menu button (below lg) or the sidebar toggle, the logo, the
// section tabs and the current category, then search and the `end` slot (the account, or a guest's sign-in links).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { shellCrumb, VIEW_COLOR, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { SearchPalette } from './search-palette';
import type { SearchFn, SearchSource } from './search-results';
import { SidebarToggle } from './sidebar-toggle';
import { useShellPlace } from './use-shell-place';

type ShellHeaderProps = {
    homeHref: string;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    sources?: SearchSource[];
    panelId: string;
    drawer: ReactNode;
    end: ReactNode;
    search?: SearchFn;
};

// The highlighter: a thick stroke in --title-field under the word, so it marks the place without covering the letters.
const MARKER_CLASSES = 'field-underline underline decoration-[0.3em] underline-offset-[-0.12em] [text-decoration-skip-ink:none]';

export function ShellHeader({ homeHref, sections, previews, categories, sources, panelId, drawer, end, search }: ShellHeaderProps) {
    const place = useShellPlace(homeHref, sections, categories);
    const crumb = shellCrumb(place, homeHref, categories);
    const currentCategoryHref = place.category !== homeHref ? place.category : null;

    return (
        <header className="sticky top-0 z-20 flex h-15 items-center gap-3 border-b border-edge bg-panel px-3 sm:gap-4 sm:px-5 lg:gap-6 lg:px-6">
            {drawer}
            <SidebarToggle panelId={panelId} />
            {/* Below 360px only the tile shows; the wordmark stays the link's name. */}
            <Link href={homeHref} className="flex min-h-11 flex-none items-center rounded-control">
                <Logo size="md" className="[&>span]:max-[22.5rem]:sr-only" />
            </Link>
            <nav aria-label="Sections" className="max-lg:hidden">
                <ul className="flex items-center gap-1">
                    {sections.map((section) => (
                        <li key={section.label}>
                            <SectionTab section={section} isCurrent={section.href === place.section} />
                        </li>
                    ))}
                </ul>
            </nav>
            {crumb && (
                <p className="flex max-w-64 min-w-0 items-center gap-3 max-lg:hidden">
                    <span aria-hidden="true" className="h-6 w-px flex-none bg-edge" />
                    <span className={`truncate pb-1 font-display text-title font-semibold tracking-[-0.015em] ${MARKER_CLASSES}`} style={{ '--title-field': crumb.color }}>
                        <span className="sr-only">Category: </span>
                        {crumb.name}
                    </span>
                </p>
            )}
            {/* Its own container, so the search button drops its label when the room left over is narrow. */}
            <div className="@container flex min-w-11 flex-1 justify-end">
                <SearchPalette
                    views={[...sections, ...previews]}
                    categories={categories}
                    sources={sources}
                    search={search}
                    currentCategoryHref={currentCategoryHref}
                />
            </div>
            {end}
        </header>
    );
}

// The current section is a containing place, not the page itself, so it is aria-current="true", never "page".
function SectionTab({ section, isCurrent }: { section: ShellView; isCurrent: boolean }) {
    const stateClasses = isCurrent ? 'font-bold text-ink' : 'font-medium text-ink-2 hover:bg-ink/6 hover:text-ink';

    return (
        <Link
            href={section.href}
            aria-current={isCurrent ? 'true' : undefined}
            className={`flex min-h-10 items-center rounded-toggle px-3 text-ui transition-colors duration-150 ${stateClasses}`}
        >
            {isCurrent ? (
                <span className={MARKER_CLASSES} style={{ '--title-field': VIEW_COLOR }}>
                    {section.label}
                </span>
            ) : (
                section.label
            )}
        </Link>
    );
}
