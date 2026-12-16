'use client';

// Search, then the view's own controls (`children`: the sort, or on Feeds its filters), and on phones the views (links,
// so Back and Forward move between them) and Select. Selects are native, so a phone opens its own picker; every control
// is 44px, so the row reads as one line.

import type { Route } from 'next';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { SearchField } from '@/components/ui/search-field';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '../../../_lib/segments';
import { SORT_LABELS, sortBy, VIEW_SORTS, type ManagerQuery, type ManagerView, type StatusFilter } from '../_lib/manager-view';

interface ManagerToolbarProps {
    query: ManagerQuery;
    search: string;
    onSearch: (search: string) => void;
    viewHref: (view: ManagerView) => Route;
    // A view tab was picked; the link does the navigating.
    onView: () => void;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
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

const VIEWS: { view: ManagerView; label: string }[] = [
    { view: 'all', label: 'All' },
    { view: 'categories', label: 'Categories' },
    { view: 'feeds', label: 'Feeds' },
];

const STATUSES: { status: StatusFilter; label: string }[] = [
    { status: 'all', label: 'All' },
    { status: 'pinned', label: 'Pinned' },
    { status: 'attention', label: 'Needs attention' },
];

export function ManagerToolbar({ query, search, onSearch, viewHref, onView, isSelecting, onSelecting, children }: ManagerToolbarProps) {
    const searchId = useId();

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
            <SearchField
                id={searchId}
                label="Search feeds and categories"
                placeholder="Search feeds and categories"
                value={search}
                onChange={onSearch}
                className={`w-full ${query.view === 'feeds' ? 'md:w-72' : 'md:w-80'}`}
            />
            <nav aria-label="Views" className={`${SEGMENTS} sm:hidden`}>
                {VIEWS.map(({ view, label }) => (
                    <Link
                        key={view}
                        href={viewHref(view)}
                        aria-current={view === query.view ? 'page' : undefined}
                        scroll={false}
                        onClick={onView}
                        className={`${SEGMENT} ${view === query.view ? SEGMENT_ON : SEGMENT_OFF}`}
                    >
                        {label}
                    </Link>
                ))}
            </nav>
            {children}
            <SelectButton isSelecting={isSelecting} onSelecting={onSelecting} className="ml-auto sm:hidden" />
        </div>
    );
}

// An action that turns the boxes on (Select) or off (Done), named for what it does now: the list head's on wider
// screens, the tools row's on phones.
export function SelectButton({ isSelecting, onSelecting, className = '' }: SelectButtonProps) {
    return (
        <button
            type="button"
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
            <div role="group" aria-label="Show" className={SEGMENTS}>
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
            <label htmlFor={id} className={`text-ui font-semibold ${isLabelHidden ? 'sr-only' : ''}`}>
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
