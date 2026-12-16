'use client';

// Phones' view and sort, in one bottom sheet: which view (links, so each keeps its URL), the view's sorts as a checked
// list, and on Feeds its filters. Picks apply at once; Done closes it.

import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '../../../_lib/segments';
import { SORT_LABELS, sortBy, VIEW_SORTS, type ManagerQuery, type ManagerView } from '../_lib/manager-view';

interface ViewSortSheetProps {
    open: boolean;
    onClose: () => void;
    query: ManagerQuery;
    viewHref: (view: ManagerView) => Route;
    // A view was picked; the link does the navigating.
    onView: () => void;
    onQuery: (query: ManagerQuery) => void;
    // The Feeds view's filters.
    filters: ReactNode;
}

export const VIEW_NAMES: Record<ManagerView, string> = { all: 'All', categories: 'Categories', feeds: 'Feeds' };

const SECTION_LABEL = 'mt-4 mb-2 px-2 text-meta font-semibold text-muted';

export function ViewSortSheet({ open, onClose, query, viewHref, onView, onQuery, filters }: ViewSortSheetProps) {
    return (
        <BottomSheet open={open} title="View and sort" onClose={onClose}>
            <div className="flex flex-col px-2">
                <p id="view-sort-show" className={SECTION_LABEL}>
                    Show
                </p>
                <div role="group" aria-labelledby="view-sort-show" className={SEGMENTS}>
                    {(['all', 'categories', 'feeds'] as const).map((view) => (
                        <Link
                            key={view}
                            href={viewHref(view)}
                            aria-current={view === query.view ? 'page' : undefined}
                            scroll={false}
                            onClick={onView}
                            className={`${SEGMENT} flex-1 justify-center ${view === query.view ? SEGMENT_ON : SEGMENT_OFF}`}
                        >
                            {VIEW_NAMES[view]}
                        </Link>
                    ))}
                </div>
                <p id="view-sort-sort" className={SECTION_LABEL}>
                    Sort
                </p>
                <div role="radiogroup" aria-labelledby="view-sort-sort" className="flex flex-col overflow-hidden rounded-control border-[1.5px] border-control-edge">
                    {VIEW_SORTS[query.view].map((sort) => (
                        <label
                            key={sort}
                            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3.5 text-ui font-semibold not-first:border-t not-first:border-rule has-checked:bg-ground-2 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2"
                        >
                            <input type="radio" name="view-sort-sort" checked={query.sort === sort} onChange={() => onQuery(sortBy(query, sort))} className="sr-only" />
                            {SORT_LABELS[sort]}
                            {query.sort === sort && <Icon name="mark-read" size="inline" />}
                        </label>
                    ))}
                </div>
                {query.view === 'feeds' && (
                    <>
                        <p className={SECTION_LABEL}>Filter</p>
                        {filters}
                    </>
                )}
                <Button onClick={onClose} className="mt-5 justify-center">
                    Done
                </Button>
            </div>
        </BottomSheet>
    );
}
