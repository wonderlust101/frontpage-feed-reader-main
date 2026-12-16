'use client';

// Search, then the view's own controls (`children`: its sort, or Feeds' filters); phones get one row of search, View and
// sort (a sheet of views, sorts and filters) and Select. Selects are native, so a phone opens its own picker.

import type { Route } from 'next';
import { useId, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { SearchField } from '@/components/ui/search-field';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '../../../_lib/segments';
import { SORT_LABELS, sortBy, VIEW_SORTS, type ManagerQuery, type ManagerView, type StatusFilter } from '../_lib/manager-view';
import { VIEW_NAMES, ViewSortSheet } from './view-sort-sheet';

interface ManagerToolbarProps {
    query: ManagerQuery;
    search: string;
    onSearch: (search: string) => void;
    viewHref: (view: ManagerView) => Route;
    onQuery: (query: ManagerQuery) => void;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
    // The Feeds view's filters, for the phone sheet.
    filters: ReactNode;
    children: ReactNode;
}

interface SelectButtonProps {
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
    className?: string;
}

interface SortSelectProps {
    query: ManagerQuery;
    onQuery: (query: ManagerQuery) => void;
}

interface FeedFiltersProps {
    query: ManagerQuery;
    onQuery: (query: ManagerQuery) => void;
    // Every category, then Uncategorized.
    categories: { value: string; name: string }[];
    attentionCount: number;
}

const STATUSES: { status: StatusFilter; label: string }[] = [
    { status: 'all', label: 'All' },
    { status: 'pinned', label: 'Pinned' },
    { status: 'attention', label: 'Needs attention' },
];

export function ManagerToolbar({ query, search, onSearch, viewHref, onQuery, isSelecting, onSelecting, filters, children }: ManagerToolbarProps) {
    const searchId = useId();
    const [isSheetOpen, setSheetOpen] = useState(false);
    const isPhone = useMediaQuery('(width < 40rem)', false);
    // Under 360px the view's name and Select leave no room for a word: the magnifier alone says what the field is.
    const isNarrow = useMediaQuery('(width < 22.5rem)', false);

    return (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5 sm:gap-x-3">
            <SearchField
                id={searchId}
                label="Search feeds and categories"
                placeholder={isNarrow ? '' : isPhone ? 'Search' : 'Search feeds and categories'}
                value={search}
                onChange={onSearch}
                // On Feeds the filters share the row, so the search takes what room is left (up to 18rem) rather than wrapping them.
                className={`min-w-0 flex-1 ${query.view === 'feeds' ? 'sm:max-w-72 sm:min-w-40' : 'sm:w-[calc(20rem*var(--text-scale))] sm:flex-none'}`}
            />
            <div className="contents max-sm:hidden">{children}</div>
            <button
                type="button"
                aria-label={`${VIEW_NAMES[query.view]}: change the view and sort`}
                aria-haspopup="dialog"
                aria-expanded={isSheetOpen}
                onClick={() => setSheetOpen(true)}
                className="flex h-11 flex-none items-center gap-1 rounded-control border-[1.5px] border-control-edge px-2.5 text-ui font-semibold hover:border-ink sm:hidden"
            >
                {VIEW_NAMES[query.view]}
                <Icon name="expand" size="inline" />
            </button>
            <SelectButton isSelecting={isSelecting} onSelecting={onSelecting} className="flex-none max-sm:px-3 sm:hidden" />
            <ViewSortSheet
                open={isSheetOpen}
                onClose={() => setSheetOpen(false)}
                query={query}
                viewHref={viewHref}
                onQuery={onQuery}
                filters={filters}
            />
        </div>
    );
}

// An action that turns the boxes on (Select) or off (Done), named for what it does now: the list head's on wider
// screens, the tools row's on phones.
export function SelectButton({ isSelecting, onSelecting, className = '' }: SelectButtonProps) {
    return (
        <button
            type="button"
            data-select-toggle
            onClick={() => onSelecting(!isSelecting)}
            className={`h-11 rounded-control border-[1.5px] px-4 text-ui font-semibold ${isSelecting ? 'border-ink bg-ink text-ground' : 'border-control-edge hover:border-ink'} ${className}`}
        >
            {isSelecting ? 'Done' : 'Select'}
        </button>
    );
}

// The view's sort: in the tools row for All and Categories, in the list head for Feeds.
export function SortSelect({ query, onQuery }: SortSelectProps) {
    return (
        <ToolbarSelect
            label="Sort"
            value={query.sort}
            onChange={(value) => {
                const sort = VIEW_SORTS[query.view].find((candidate) => candidate === value);

                if (sort)
                    onQuery(sortBy(query, sort));
            }}
        >
            {VIEW_SORTS[query.view].map((sort) => (
                <option key={sort} value={sort}>
                    {SORT_LABELS[sort]}
                </option>
            ))}
        </ToolbarSelect>
    );
}

// The Feeds view's own filters, in the tools row beside the search.
export function FeedFilters({ query, onQuery, categories, attentionCount }: FeedFiltersProps) {
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
            <ToolbarSelect label="Category" value={query.category ?? ''} onChange={(category) => onQuery({ ...query, category: category || null })} isLabelHidden>
                <option value="">All categories</option>
                {categories.map((category) => (
                    <option key={category.value} value={category.value}>
                        {category.name}
                    </option>
                ))}
            </ToolbarSelect>
            <div role="group" aria-label="Filter" className={SEGMENTS}>
                {STATUSES.map(({ status, label }) => {
                    const isCurrent = query.status === status;

                    return (
                        <button
                            key={status}
                            type="button"
                            aria-pressed={isCurrent}
                            onClick={() => onQuery({ ...query, status })}
                            className={`${SEGMENT} ${isCurrent ? SEGMENT_ON : SEGMENT_OFF}`}
                        >
                            {label}
                            {/* Status colors are text, never a fill; on the ink segment the toast's error tone keeps its contrast. */}
                            {status === 'attention' && attentionCount > 0 && (
                                <span className={`font-bold ${isCurrent ? 'text-error-inverse' : 'text-error'}`}>
                                    {attentionCount}
                                    <span className="sr-only"> feeds</span>
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

interface ToolbarSelectProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    // The select's own first option says what it is ("All categories"), so its label is for screen readers only.
    isLabelHidden?: boolean;
    children: ReactNode;
}

function ToolbarSelect({ label, value, onChange, isLabelHidden = false, children }: ToolbarSelectProps) {
    const id = useId();

    return (
        <span className="flex min-w-0 items-center gap-2">
            {/* Under 360px "Sort" is read, not shown: beside select mode's box it would push the select onto a line of its own. */}
            <label htmlFor={id} className={`text-ui font-semibold ${isLabelHidden ? 'sr-only' : 'max-[22.5rem]:sr-only'}`}>
                {label}
            </label>
            <span className="relative flex min-w-0 items-center">
                <select
                    id={id}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className="h-11 w-full max-w-64 min-w-0 cursor-pointer appearance-none truncate rounded-control border-[1.5px] border-control-edge bg-control-fill pr-9 pl-3.5 text-field font-semibold text-ink hover:border-ink"
                >
                    {children}
                </select>
                <Icon name="expand" size="inline" className="pointer-events-none absolute right-3" />
            </span>
        </span>
    );
}
