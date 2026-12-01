'use client';

// The Feeds view: every feed once, flat, sorted by its column headings. Its category is a quiet select, so moving one
// feed is a single pick. On a phone each row folds to two lines (title, then category and status) and its box shows
// only while selecting, when a tap anywhere on the row selects it.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import { memo, useState } from 'react';
import { QuietSelect } from '@/components/ui/quiet-select';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import type { FeedDestination } from '@/features/subscriptions/components/feed-row-menu';
import { feedKey, type ManagerQuery, type ManagerSort } from '@/features/subscriptions/library-view';
import { FeedLabel, ROW_HOVER, SELECTED_ROW, SELECTION_CELL, SortHeader, StatusMark, SubscribedDate, type RowKit } from './library-rows';

type FeedsTableProps = {
    rows: Subscription[];
    query: ManagerQuery;
    onSort: (sort: ManagerSort) => void;
    kit: RowKit;
    destinations: FeedDestination[];
    onMove: (feed: Subscription, categoryId: string | null) => void;
    selectAll: { checked: boolean; mixed: boolean; onToggle: () => void };
};

type FeedRowProps = {
    feed: Subscription;
    isSelected: boolean;
    isRenaming: boolean;
    isSelecting: boolean;
    color: string;
    categoryName: string;
    destinations: FeedDestination[];
    kit: RowKit;
    onMove: (feed: Subscription, categoryId: string | null) => void;
};

// shortcut: no virtual list; rows are memoised and each select draws its options only when reached, which stays quick
// to the 2000-feed limit; past that, virtualise the rows.
export function FeedsTable({ rows, query, onSort, kit, destinations, onMove, selectAll }: FeedsTableProps) {
    return (
        <table className="w-full border-collapse">
            <caption className="sr-only">Feeds</caption>
            <thead>
                <tr className="rule-b">
                    <th scope="col" className={`w-10 py-2 pl-2 text-left align-bottom ${SELECTION_CELL}`}>
                        <span className="flex min-h-9 items-center">
                            <SelectCheckbox label="Select every feed shown" data-select-all checked={selectAll.checked} mixed={selectAll.mixed} onChange={selectAll.onToggle} />
                        </span>
                    </th>
                    <SortHeader label="Feed" sort="name" current={query} onSort={onSort} />
                    <SortHeader label="Category" sort="category" current={query} onSort={onSort} className="max-md:hidden" />
                    <SortHeader label="Subscribed" sort="subscribed" current={query} onSort={onSort} className="max-lg:hidden" />
                    <SortHeader label="Status" sort="status" current={query} onSort={onSort} className="max-md:hidden" />
                    <th scope="col" className="w-12">
                        <span className="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                {rows.map((feed) => (
                    <FeedRow
                        key={feed.id}
                        feed={feed}
                        isSelected={kit.isSelected(feedKey(feed.id))}
                        isRenaming={kit.renameForm(feedKey(feed.id)) !== null}
                        isSelecting={kit.rowTap(feedKey(feed.id)) !== undefined}
                        color={kit.fieldColor(feed.categoryId)}
                        categoryName={kit.categoryName(feed.categoryId)}
                        destinations={destinations}
                        kit={kit}
                        onMove={onMove}
                    />
                ))}
            </tbody>
        </table>
    );
}

// Redrawn only when what it shows changes; the kit's handlers act on the latest state whenever they run.
const FeedRow = memo(
    function FeedRow({ feed, isSelected, color, categoryName, destinations, kit, onMove }: FeedRowProps) {
        const key = feedKey(feed.id);
        const phoneDetail = (
            <span className="flex flex-wrap items-center gap-x-3 text-meta text-muted md:hidden">
                <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="field-dot fill-edge size-2.5 flex-none rounded-full" style={{ background: color }} />
                    {categoryName}
                </span>
                <StatusMark feed={feed} />
            </span>
        );
        const onTap = kit.rowTap(key);

        return (
            <tr data-row-key={key} onClick={onTap} className={`border-b border-rule-soft ${isSelected ? SELECTED_ROW : ROW_HOVER} ${onTap ? 'cursor-pointer' : ''}`}>
                <td className={`py-2.5 pl-2 align-top ${SELECTION_CELL}`}>
                    <SelectCheckbox label={`Select ${feed.title}`} checked={isSelected} onChange={() => kit.toggle(key)} className="mt-0.5" />
                </td>
                <td className="py-2.5 pr-3 align-top">{kit.renameForm(key) ?? <FeedLabel feed={feed} color={color} detail={phoneDetail} />}</td>
                <td className="py-1.5 pr-3 align-top max-md:hidden">
                    <CategorySelect feed={feed} color={color} destinations={destinations} onMove={onMove} />
                </td>
                <td className="py-2.5 pr-3 align-top whitespace-nowrap text-muted max-lg:hidden">
                    <SubscribedDate createdAt={feed.createdAt} />
                </td>
                <td className="py-2.5 pr-3 align-top whitespace-nowrap max-md:hidden">
                    <StatusMark feed={feed} />
                </td>
                <td className="py-0 pr-1 text-right align-top lg:py-1.5 pointer-coarse:py-0">{kit.feedMenu(feed)}</td>
            </tr>
        );
    },
    (before, after) =>
        before.feed === after.feed &&
        before.isSelected === after.isSelected &&
        before.isRenaming === after.isRenaming &&
        before.isSelecting === after.isSelecting &&
        before.color === after.color &&
        before.categoryName === after.categoryName &&
        before.destinations === after.destinations,
);

// Until the pointer or focus reaches it, the select holds only the feed's own category: a table of many feeds would
// otherwise carry every category's option in every row.
function CategorySelect({ feed, color, destinations, onMove }: Pick<FeedRowProps, 'feed' | 'color' | 'destinations' | 'onMove'>) {
    const [isReached, setIsReached] = useState(false);
    const current = destinations.find((destination) => destination.id === feed.categoryId);
    const options = isReached ? destinations : current ? [current] : [];

    return (
        <QuietSelect
            label={`Category for ${feed.title}`}
            value={feed.categoryId ?? UNCATEGORIZED}
            onChange={(event) => onMove(feed, event.target.value === UNCATEGORIZED ? null : event.target.value)}
            onPointerEnter={() => setIsReached(true)}
            onFocus={() => setIsReached(true)}
            lead={<span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: color }} />}
            className="w-full max-w-72"
        >
            {options.map((destination) => (
                <option key={destination.id ?? UNCATEGORIZED} value={destination.id ?? UNCATEGORIZED}>
                    {destination.name}
                </option>
            ))}
        </QuietSelect>
    );
}
