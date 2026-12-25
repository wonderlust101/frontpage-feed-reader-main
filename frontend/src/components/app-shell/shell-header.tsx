'use client';

// The sticky header, the page's one banner: the drawer's menu button (below lg), the logo, the section tabs, then search
// and the `end` slot (the account, or a guest's sign-in links). The sidebar toggle is the sidebar's own first row.

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { showsSectionTabs, type ShellView } from './nav-entries';
import { SearchPalette, type SearchNotice } from './search/search-palette';
import type { SearchFn, SearchSource, ShellCommand } from './search/search-results';
import { useShell } from './shell-context';

interface ShellHeaderProps {
    sources?: SearchSource[];
    // What the search couldn't look through.
    searchNotice?: SearchNotice;
    places?: ShellView[];
    commands?: ShellCommand[];
    drawer: ReactNode;
    end: ReactNode;
    search?: SearchFn;
    onJump?: (href: string) => void;
}

export function ShellHeader({ sources, searchNotice, places = [], commands, drawer, end, search, onJump }: ShellHeaderProps) {
    const { homeHref, sections, previews, categories, place } = useShell();
    const currentCategoryHref = place.category !== homeHref ? place.category : null;
    const hasSectionTabs = showsSectionTabs(sections);
    // Without tabs, home is the sidebar's All Items, so search names it that rather than "Feed".
    const goToSections = hasSectionTabs ? sections : sections.map((section) => (section.href === homeHref ? { ...section, label: 'All Items' } : section));
    const headerRef = useRef<HTMLElement>(null);

    // --shell-header-h is the room the header takes at the top while it sticks: 4rem, more when large text wraps it,
    // none once it stops sticking. The date headings sit under it and focus scrolled into view clears it (WCAG 2.4.11).
    useEffect(() => {
        const header = headerRef.current;
        const root = document.documentElement;

        if (!header)
            return;

        const measure = () => {
            const isSticky = getComputedStyle(header).position === 'sticky';

            root.style.setProperty('--shell-header-h', isSticky ? `${header.offsetHeight}px` : '0px');
            // Its height whether it sticks or not: the reader's bar slides from under it where it doesn't.
            root.style.setProperty('--shell-header-box', `${header.offsetHeight}px`);
        };

        const observer = new ResizeObserver(measure);

        observer.observe(header);
        window.addEventListener('resize', measure);

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
            root.style.removeProperty('--shell-header-h');
            root.style.removeProperty('--shell-header-box');
        };
    }, []);

    return (
        // From lg the items group by meaning: the logo, room before where you are, the tools apart. On a
        // narrow screen with a large text setting it tightens, then wraps rather than pushing anything off-screen, and stops
        // being sticky ([@media(width<=20rem)], in rem so it follows the text size) so it never holds a quarter of the screen.
        <header ref={headerRef} className="shell-header sticky top-0 z-20 flex [@media(width<=20rem)]:static max-lg:[@media(max-height:24rem)]:static min-h-16 flex-wrap items-center gap-x-3 gap-y-2 border-b border-edge bg-panel px-3 py-2 max-[24.375rem]:gap-x-2 max-[24.375rem]:px-2 sm:gap-x-4 sm:px-5 lg:h-16 lg:flex-nowrap lg:pr-6 lg:pl-2.75 lg:py-0">
            {drawer}
            {/* Below 22.75rem (364px at the default text size) the wordmark can't fit beside a guest's Sign up, so only the
                tile shows; the wordmark stays the link's name. From lg the tile's centre lines up with the sidebar's icons below
                it (the toggle, All Items). */}
            <Link href={homeHref} className="flex min-h-11 flex-none items-center rounded-control lg:ml-1">
                <Logo size="md" className="[&>span]:max-[22.75rem]:sr-only" />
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
            {/* Its own container, so the search button drops its label when the room left over is narrow; wider, it is a field
                centred in that room, up to 36rem; while it is only the icon (a phone, or a narrow room) it keeps to the end. */}
            <div className="@container flex min-w-11 flex-1 justify-end sm:justify-center lg:mr-2">
                <SearchPalette
                    commands={commands}
                    views={[...goToSections, ...places, ...previews]}
                    categories={categories}
                    sources={sources}
                    notice={searchNotice}
                    search={search}
                    onJump={onJump}
                    currentCategoryHref={currentCategoryHref}
                />
            </div>
            {/* The end keeps a guest's room (Sign up; Sign in and Create account from lg) for every visitor and for the loading
                shell, which can't know who it is drawing: search is centred in what's left, so no one's arrival moves it. */}
            <div className="ml-auto flex min-w-22 justify-end min-[25.5rem]:min-w-26 lg:min-w-62">{end}</div>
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
