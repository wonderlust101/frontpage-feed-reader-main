'use client';

// The toolbar over the rows: search, the three views (links, so Back and Forward move between them), the sort, and on
// the Feeds view its filters (a category, and All, Pinned or Needs attention). Sort and filters are native selects, so a
// phone opens its own picker. On a phone, Select turns the rows' boxes on.

import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { SearchField } from '@/components/ui/search-field';
import { sortBy, VIEW_SORTS, type ManagerQuery, type ManagerSort, type ManagerView, type StatusFilter } from '@/features/subscriptions/library-view';

type ManagerToolbarProps = {
    query: ManagerQuery;
    search: string;
    onSearch: (search: string) => void;
    viewHref: (view: ManagerView) => string;
    onQuery: (query: ManagerQuery) => void;
    // The Feeds view's category filter: every category, then Uncategorized.
    categories: { value: string; name: string }[];
    attentionCount: number;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
};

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

const SEGMENT = 'flex h-9 items-center gap-2 px-3 text-ui font-semibold';

export function ManagerToolbar({ query, search, onSearch, viewHref, onQuery, categories, attentionCount, isSelecting, onSelecting }: ManagerToolbarProps) {
    const searchId = useId();
    const isFeeds = query.view === 'feeds';

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
            <SearchField id={searchId} label="Search feeds and categories" placeholder="Search feeds and categories" value={search} onChange={onSearch} className="w-full md:w-80" />
            <nav aria-label="Views" className="flex overflow-hidden rounded-control border-[1.5px] border-ink">
                {VIEWS.map(({ view, label }) => (
                    <Link
                        key={view}
                        href={viewHref(view)}
                        aria-current={view === query.view ? 'page' : undefined}
                        scroll={false}
                        className={`${SEGMENT} not-first:border-l-[1.5px] not-first:border-ink ${view === query.view ? 'bg-ink text-ground' : 'hover:bg-ink/6'}`}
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
            <button
                type="button"
                aria-pressed={isSelecting}
                onClick={() => onSelecting(!isSelecting)}
                className={`ml-auto h-9 rounded-control px-4 text-ui font-semibold md:hidden ${isSelecting ? 'bg-ink text-ground' : 'border-[1.5px] border-ink'}`}
            >
                {isSelecting ? 'Done' : 'Select'}
            </button>
            {isFeeds && (
                <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2.5">
                    <ToolbarSelect label="Category" value={query.category ?? ''} onChange={(category) => onQuery({ ...query, category: category || null })}>
                        <option value="">All categories</option>
                        {categories.map((category) => (
                            <option key={category.value} value={category.value}>
                                {category.name}
                            </option>
                        ))}
                    </ToolbarSelect>
                    <div role="group" aria-label="Show" className="flex overflow-hidden rounded-control border-[1.5px] border-ink">
                        {STATUSES.map(({ status, label }) => (
                            <button
                                key={status}
                                type="button"
                                aria-pressed={query.status === status}
                                onClick={() => onQuery({ ...query, status })}
                                className={`${SEGMENT} not-first:border-l-[1.5px] not-first:border-ink ${query.status === status ? 'bg-ink text-ground' : 'hover:bg-ink/6'}`}
                            >
                                {label}
                                {status === 'attention' && attentionCount > 0 && (
                                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-error px-1.5 text-meta leading-none font-bold text-ground">
                                        {attentionCount}
                                        <span className="sr-only"> feeds</span>
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function ToolbarSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
    const id = useId();

    return (
        <span className="flex items-center gap-2">
            <label htmlFor={id} className="text-ui font-semibold">
                {label}
            </label>
            <span className="relative flex items-center">
                <select
                    id={id}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className="h-9 max-w-56 cursor-pointer appearance-none truncate rounded-control border-[1.5px] border-ink bg-control-fill pr-8 pl-3 text-ui font-semibold text-ink"
                >
                    {children}
                </select>
                <Icon name="expand" size="inline" className="pointer-events-none absolute right-2.5" />
            </span>
        </span>
    );
}
