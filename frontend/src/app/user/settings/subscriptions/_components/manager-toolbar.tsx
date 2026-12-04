'use client';

// The toolbar over the rows: search, the three views (links, so Back and Forward move between them) and the sort, then,
// on the Feeds view, a row of its filters (a category, and All, Pinned or Needs attention). Sort and filters are native
// selects, so a phone opens its own picker. On a phone, Select turns the rows' boxes on. Every control is 44px, the
// search field's height, so the row reads as one line.

import type { Route } from 'next';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { SearchField } from '@/components/ui/search-field';
import { sortBy, VIEW_SORTS, type ManagerQuery, type ManagerSort, type ManagerView, type StatusFilter } from '../_lib/manager-view';

interface ManagerToolbarProps {
    query: ManagerQuery;
    search: string;
    onSearch: (search: string) => void;
    viewHref: (view: ManagerView) => Route;
    onQuery: (query: ManagerQuery) => void;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
}

interface FeedFiltersProps {
    query: ManagerQuery;
    onQuery: (query: ManagerQuery) => void;
    // Every category, then Uncategorized.
    categories: { value: string; name: string }[];
    attentionCount: number;
}

const VIEWS: { view: ManagerView; label: string }[] = [
    { view: 'all', label: 'All items' },
    { view: 'categories', label: 'Categories' },
    { view: 'feeds', label: 'Feeds' },
];

const SORT_LABELS: Record<ManagerSort, string> = {
    order: 'Your order',
    name: 'Name A–Z',
    feeds: 'Most feeds',
    unread: 'Most unread',
    category: 'Category',
    subscribed: 'Newest first',
    status: 'Status',
};

const STATUSES: { status: StatusFilter; label: string }[] = [
    { status: 'all', label: 'All' },
    { status: 'pinned', label: 'Pinned' },
    { status: 'attention', label: 'Needs attention' },
];

// No overflow clipping, so a segment's focus ring shows in full; the end segments round their own corners instead, and
// the focused one rises above its neighbours.
const SEGMENTS = 'flex h-11 rounded-control border-[1.5px] border-control-edge';

// The group's edge sits inside its 44px; each segment's hit area reaches over it (before:), so a tap there still counts.
const SEGMENT =
    'segment relative flex h-full items-center gap-2 px-2.5 text-ui font-semibold whitespace-nowrap not-first:border-l-[1.5px] not-first:border-control-edge first:rounded-l-[calc(var(--radius-control)-1.5px)] last:rounded-r-[calc(var(--radius-control)-1.5px)] focus-visible:z-10 min-[22.5rem]:px-3 sm:px-3.5 before:absolute before:inset-x-0 before:-inset-y-[1.5px]';

export function ManagerToolbar({ query, search, onSearch, viewHref, onQuery, isSelecting, onSelecting }: ManagerToolbarProps) {
    const searchId = useId();

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
            <SearchField id={searchId} label="Search feeds and categories" placeholder="Search feeds and categories" value={search} onChange={onSearch} className="w-full md:w-80" />
            <nav aria-label="Views" className={SEGMENTS}>
                {VIEWS.map(({ view, label }) => (
                    <Link
                        key={view}
                        href={viewHref(view)}
                        aria-current={view === query.view ? 'page' : undefined}
                        scroll={false}
                        className={`${SEGMENT} ${view === query.view ? 'bg-ink text-ground' : 'hover:bg-ground-2'}`}
                    >
                        {label}
                    </Link>
                ))}
            </nav>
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
            {/* An action that turns the boxes on (Select) or off (Done), named for what it does now. */}
            <button
                type="button"
                onClick={() => onSelecting(!isSelecting)}
                className={`ml-auto h-11 rounded-control border-[1.5px] px-4 text-ui font-semibold md:hidden ${isSelecting ? 'border-ink bg-ink text-ground' : 'border-control-edge'}`}
            >
                {isSelecting ? 'Done' : 'Select'}
            </button>
        </div>
    );
}

// The Feeds view's own filters. They stay put while rows are selected, so the rows never move under the pointer.
export function FeedFilters({ query, onQuery, categories, attentionCount }: FeedFiltersProps) {
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
            <ToolbarSelect label="Category" value={query.category ?? ''} onChange={(category) => onQuery({ ...query, category: category || null })} hideLabelOnPhone>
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
                            className={`${SEGMENT} ${isCurrent ? 'bg-ink text-ground' : 'hover:bg-ground-2'}`}
                        >
                            {label}
                            {/* Status colors are text, never a fill; on the ink segment the toast's error tone keeps its contrast. */}
                            {status === 'attention' && attentionCount > 0 && (
                                <span className={`font-bold tabular-nums ${isCurrent ? 'text-toast-error' : 'text-error'}`}>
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
    // On a phone the select's own first option says what it is ("All categories"), so its label can step aside.
    hideLabelOnPhone?: boolean;
    children: ReactNode;
}

function ToolbarSelect({ label, value, onChange, hideLabelOnPhone = false, children }: ToolbarSelectProps) {
    const id = useId();

    return (
        <span className="flex min-w-0 items-center gap-2">
            <label htmlFor={id} className={`text-ui font-semibold ${hideLabelOnPhone ? 'max-md:sr-only' : ''}`}>
                {label}
            </label>
            <span className="relative flex min-w-0 items-center">
                <select
                    id={id}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className="h-11 w-full max-w-64 min-w-0 cursor-pointer appearance-none truncate rounded-control border-[1.5px] border-control-edge bg-control-fill pr-9 pl-3.5 text-ui font-semibold text-ink hover:border-ink"
                >
                    {children}
                </select>
                <Icon name="expand" size="inline" className="pointer-events-none absolute right-3" />
            </span>
        </span>
    );
}
