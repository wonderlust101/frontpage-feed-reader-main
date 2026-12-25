// The three views as index-divider tabs on wider screens (phones pick a view from the tools row's View and sort). They are
// links, so Back and Forward move between views. Every tab keeps the same edge, so switching views moves nothing.

import type { Route } from 'next';
import Link from 'next/link';
import type { ManagerView } from '../_lib/manager-view';

const TAB = 'rounded-t-control border-[1.5px] border-b-0 px-3.5 text-ui font-semibold';

// The current tab is paper with a Lemon strip, standing on the line and covering it, so it reads as the front divider;
// the others sit behind on Ground 2. Shared with the skeleton, which draws the same tabs.
export const CURRENT_TAB = `${TAB} -mb-[1.5px] border-ink bg-workspace pt-2.5 pb-[calc(0.5rem+1.5px)] shadow-[inset_0_4px_0_var(--color-field-lemon)]`;

export const OTHER_TAB = `${TAB} border-control-edge bg-ground-2 py-2 text-ink-2`;

const LOOSE_TAB = 'min-h-9.5 rounded-control border-[1.5px] border-control-edge px-3.5 text-ui font-semibold';
const LOOSE_CURRENT = 'bg-workspace shadow-[inset_0_4px_0_var(--color-field-lemon)]';
const LOOSE_OTHER = 'bg-ground-2 text-ink-2';

interface ManagerTabsProps {
    view: ManagerView;
    viewHref: (view: ManagerView) => Route;
    // None while the lists couldn't load: the tabs then stand apart, with no list for them to divide.
    counts?: { categories: number; feeds: number };
}

export function ManagerTabs({ view, viewHref, counts }: ManagerTabsProps) {
    const tabs: { view: ManagerView; label: string; count?: number }[] = [
        { view: 'all', label: 'All' },
        { view: 'categories', label: 'Categories', count: counts?.categories },
        { view: 'feeds', label: 'Feeds', count: counts?.feeds },
    ];

    return (
        // Wraps rather than running past its line at the largest text sizes.
        <nav aria-label="Views" className={`flex flex-wrap max-sm:hidden ${counts ? 'items-end gap-1.5 border-b-[1.5px] border-ink' : 'gap-2'}`}>
            {tabs.map((tab) => {
                const isCurrent = tab.view === view;

                return (
                    <Link
                        key={tab.view}
                        href={viewHref(tab.view)}
                        aria-current={isCurrent ? 'page' : undefined}
                        scroll={false}
                        className={`flex items-center gap-2 ${counts ? '' : LOOSE_TAB} ${isCurrent ? `${counts ? CURRENT_TAB : LOOSE_CURRENT} text-ink forced-colors:border-[Highlight]` : `${counts ? OTHER_TAB : LOOSE_OTHER} hover:text-ink`}`}
                    >
                        {tab.label}
                        {tab.count !== undefined && (
                            <>
                                {' '}
                                <span className="text-meta text-muted tabular-nums">{tab.count.toLocaleString('en')}</span>
                            </>
                        )}
                    </Link>
                );
            })}
        </nav>
    );
}
