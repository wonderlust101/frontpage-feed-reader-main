// The three views as index-divider tabs on wider screens (phones pick a view from the tools row's View and sort). They are
// links, so Back and Forward move between views. Every tab keeps the same edge, so switching views moves nothing.

import type { Route } from 'next';
import Link from 'next/link';
import type { ManagerView } from '../_lib/manager-view';

interface ManagerTabsProps {
    view: ManagerView;
    viewHref: (view: ManagerView) => Route;
    categories: number;
    feeds: number;
    // A tab was picked; the link does the navigating.
    onView: () => void;
}

export function ManagerTabs({ view, viewHref, categories, feeds, onView }: ManagerTabsProps) {
    const tabs: { view: ManagerView; label: string; count?: number }[] = [
        { view: 'all', label: 'All' },
        { view: 'categories', label: 'Categories', count: categories },
        { view: 'feeds', label: 'Feeds', count: feeds },
    ];

    return (
        <nav aria-label="Views" className="flex items-end gap-1.5 border-b-[1.5px] border-ink max-sm:hidden">
            {tabs.map((tab) => {
                const isCurrent = tab.view === view;

                return (
                    <Link
                        key={tab.view}
                        href={viewHref(tab.view)}
                        aria-current={isCurrent ? 'page' : undefined}
                        scroll={false}
                        onClick={onView}
                        // The current tab is paper with a Lemon strip, standing on the line and covering it, so it reads as
                        // the front divider; the others sit behind on Ground 2.
                        className={`flex items-center gap-2 rounded-t-control border-[1.5px] border-b-0 px-3.5 text-ui font-semibold ${
                            isCurrent
                                ? '-mb-[1.5px] border-ink bg-workspace pt-2.5 pb-[calc(0.5rem+1.5px)] text-ink shadow-[inset_0_4px_0_var(--color-field-lemon)]'
                                : 'border-control-edge bg-ground-2 py-2 text-ink-2 hover:text-ink'
                        }`}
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
