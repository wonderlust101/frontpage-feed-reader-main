'use client';

// The drawer's navigation (below lg): the same rows and markers as the header and sidebar, account at the foot. It is
// drawn as the drawer opens, which starts at the top of its list: where the current row would be out of view (below the
// fold, or under the account row), the list opens scrolled to show it, centred between the logo strip and the account
// row so what is around it shows too. A row already in view is left where it is.

import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { Icon } from '@/components/ui/icon';
import { CategoryList, type PanelSlots, type RowMenu } from './category-list';
import { shellEntries, showsSectionTabs, VIEW_COLOR, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { NavRow } from './nav-row';
import { ShellPreviews } from './shell-previews';
import { useShellPlace } from './use-shell-place';

interface ShellNavProps {
    homeHref: Route;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    pinned?: ShellCategory[];
    account: ReactNode;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    nav?: ReactNode;
    foot?: ReactNode;
}

export function ShellNav({ homeHref, sections, previews, categories, pinned = [], account, rowMenu, panel, nav, foot }: ShellNavProps) {
    const place = useShellPlace(homeHref, sections, shellEntries(categories, pinned));
    const sectionsHeadingId = useId();
    const topRef = useRef<HTMLDivElement>(null);
    const accountRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const top = topRef.current;
        const account = accountRef.current;
        const scroller = top?.parentElement?.parentElement;

        if (!top || !account || !scroller)
            return;

        // A feed's row comes a frame or two after its category's (it is drawn deferred), so look for a moment.
        let frames = 0;
        let frame = requestAnimationFrame(function reveal() {
            const row = scroller.querySelector('nav[data-category-list] [aria-current]');

            if (!row) {
                if (++frames < 10)
                    frame = requestAnimationFrame(reveal);

                return;
            }

            const from = top.getBoundingClientRect().bottom;
            const to = account.getBoundingClientRect().top;
            const box = row.getBoundingClientRect();

            if (box.top < from || box.bottom > to)
                scroller.scrollTop += box.top + box.height / 2 - (from + to) / 2;
        });

        return () => cancelAnimationFrame(frame);
    }, []);

    return (
        <div className="flex flex-1 flex-col gap-5">
            {/* Where the header's logo is: past the close button, which sits where the menu button was. The strip sticks to the
                top (reaching over the drawer's top padding) so the list scrolls under it, never under the close button. */}
            <div ref={topRef} className="sticky -top-2.5 z-10 -mx-3 -mt-2.5 bg-panel px-3 pt-2.5">
                <Link href={homeHref} className="ml-14 flex max-[24.375rem]:ml-12 sm:ml-17 min-h-11 w-fit items-center rounded-control px-3">
                    <Logo size="md" />
                </Link>
            </div>
            {/* The header's tabs, as rows. */}
            {showsSectionTabs(sections) && (
                <nav aria-labelledby={sectionsHeadingId}>
                    <h2 id={sectionsHeadingId} className="pb-3 pl-3 font-display text-title leading-none font-bold tracking-[-0.02em]">
                        Sections
                    </h2>
                    <ul className="flex flex-col gap-0.5">
                        {sections.map((section) => (
                            <li key={section.label}>
                                <NavRow
                                    href={section.href}
                                    label={section.label}
                                    lead={<Icon name={section.icon} />}
                                    color={VIEW_COLOR}
                                    isCurrent={section.href === place.section}
                                    ariaCurrent="true"
                                    count={section.count}
                                />
                            </li>
                        ))}
                    </ul>
                </nav>
            )}
            {nav ?? <CategoryList homeHref={homeHref} categories={categories} pinned={pinned} currentHref={place.category} rowMenu={rowMenu} panel={panel} />}
            {/* Previews follow the categories, so one opening grows down and the tapped row stays under the thumb. */}
            <ShellPreviews previews={previews} opens="in-place" />
            {foot && <div className="mt-auto">{foot}</div>}
            {/* While a toast shows above the account row, room after the list as tall as the toast, so its last rows can scroll
                clear of it; a spacer rather than padding, which would lift the sticky account row up behind the toast. */}
            <div aria-hidden="true" className="hidden flex-none [dialog[data-toast]_&]:block [dialog[data-toast]_&]:h-[calc(var(--toast-room,5.5rem)-1rem)]" />
            {/* Stuck to the drawer's foot while the list scrolls behind it: for a guest it holds the one sign-up offer. The
                negative offset and margin reach over the drawer's bottom padding, so no list shows under it. */}
            <div ref={accountRef} data-account="row" className={`sticky -bottom-4 -mb-4 border-t border-edge bg-panel pt-3 pb-4 ${foot ? '' : 'mt-auto'}`}>
                {account}
            </div>
        </div>
    );
}
