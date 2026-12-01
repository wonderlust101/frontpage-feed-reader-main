'use client';

// The drawer's navigation (below lg): the same rows and markers as the header and sidebar, account at the foot.

import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { Icon } from '@/components/ui/icon';
import { CategoryList, type PanelSlots, type RowMenu } from './category-list';
import { shellEntries, showsSectionTabs, VIEW_COLOR, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { NavRow } from './nav-row';
import { ShellPreviews } from './shell-previews';
import { useShellPlace } from './use-shell-place';

type ShellNavProps = {
    homeHref: string;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    pinned?: ShellCategory[];
    account: ReactNode;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
    nav?: ReactNode;
    foot?: ReactNode;
};

export function ShellNav({ homeHref, sections, previews, categories, pinned = [], account, rowMenu, panel, nav, foot }: ShellNavProps) {
    const place = useShellPlace(homeHref, sections, shellEntries(categories, pinned));
    const sectionsHeadingId = useId();

    return (
        <div className="flex flex-1 flex-col gap-5">
            {/* Where the header's logo is: past the close button, which sits where the menu button was. The strip sticks to the
                top (reaching over the drawer's top padding) so the list scrolls under it, never under the close button. */}
            <div className="sticky -top-2.5 z-10 -mx-3 -mt-2.5 bg-panel px-3 pt-2.5">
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
            {/* Stuck to the drawer's foot while the list scrolls behind it: for a guest it holds the one sign-up offer. The
                negative offset and margin reach over the drawer's bottom padding, so no list shows under it. */}
            <div data-account="row" className={`sticky -bottom-4 -mb-4 border-t border-edge bg-panel pt-3 pb-4 ${foot ? '' : 'mt-auto'}`}>
                {account}
            </div>
        </div>
    );
}
