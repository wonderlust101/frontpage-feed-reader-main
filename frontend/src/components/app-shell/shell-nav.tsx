'use client';

// The drawer's navigation (below lg): the same rows and markers as the header and sidebar, account at the foot.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { Icon } from '@/components/ui/icon';
import { CategoryList, type PanelSlots, type RowMenu } from './category-list';
import { VIEW_COLOR, type ShellCategory, type ShellPreview, type ShellView } from './nav-entries';
import { NavRow } from './nav-row';
import { ShellPreviews } from './shell-previews';
import { useShellPlace } from './use-shell-place';

type ShellNavProps = {
    homeHref: string;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    account: ReactNode;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

export function ShellNav({ homeHref, sections, previews, categories, account, rowMenu, panel }: ShellNavProps) {
    const place = useShellPlace(homeHref, sections, categories);
    // Home is All items in the category list, so only the other sections get rows here.
    const otherSections = sections.filter((section) => section.href !== homeHref);

    return (
        <div className="flex flex-1 flex-col gap-5">
            <Link href={homeHref} className="flex min-h-11 items-center self-start rounded-control px-3">
                <Logo size="md" />
            </Link>
            {otherSections.length > 0 && (
                <nav aria-label="Sections">
                    <ul className="flex flex-col gap-0.5">
                        {otherSections.map((section) => (
                            <li key={section.label}>
                                <NavRow
                                    href={section.href}
                                    label={section.label}
                                    lead={<Icon name={section.icon} />}
                                    color={VIEW_COLOR}
                                    isCurrent={section.href === place.section}
                                    count={section.count}
                                />
                            </li>
                        ))}
                    </ul>
                </nav>
            )}
            <CategoryList homeHref={homeHref} categories={categories} currentHref={place.category} rowMenu={rowMenu} panel={panel} />
            <div className="mt-auto flex flex-col gap-3">
                <ShellPreviews previews={previews} />
                <div data-account="row" className="border-t border-edge pt-3">
                    {account}
                </div>
            </div>
        </div>
    );
}
