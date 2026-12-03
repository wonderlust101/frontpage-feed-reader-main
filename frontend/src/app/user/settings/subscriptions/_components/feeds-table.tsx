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
import { useSettings, useSettingsActions } from '../_lib/settings-store';
import { FeedLabel, ROW_HOVER, SELECTED_ROW, SELECTION_CELL, SortHeader, StatusMark, SubscribedDate, useRowTap, type RowKit } from './library-rows';
import { ROW_KEYS_HINT_ID, useRowKeys } from './use-row-keys';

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

// Each row is its own grid on the same columns, so a row off screen can skip rendering (content-visibility): a table's
// rows can't, and the browser would lay out, paint and hit-test every one on each change. The explicit roles keep it a
// table for screen readers whatever its display. Below xl the title is a little wider than the category, and the date
// waits for xl, where it doesn't squeeze them (Sort still offers Newest first).
const COLUMNS =
    'grid grid-cols-[minmax(0,1fr)_3rem] max-md:group-data-[selecting=true]/manager:grid-cols-[2.5rem_minmax(0,1fr)_3rem] md:grid-cols-[2.5rem_minmax(0,1.25fr)_minmax(0,1fr)_7rem_3rem] xl:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)_8rem_7rem_3rem]';

// Off screen, a row is skipped and holds its last height (an estimate of one line until it was first drawn).
const OFF_SCREEN_SKIPPED = '[content-visibility:auto] [contain-intrinsic-size:auto_3.25rem]';

// shortcut: no virtual list; rows are memoised, skipped off screen, and each select draws its options only when reached,
// which stays quick to the 2000-feed limit; past that, virtualise the rows.
export function FeedsTable({ rows, query, onSort, kit, destinations, onMove, selectAll }: FeedsTableProps) {
    const listRef = useRowKeys<HTMLTableElement>();
    const selected = useSettings((state) => state.selected);
    const isSelecting = useSettings((state) => state.isSelecting);

    return (
        <table ref={listRef} role="table" aria-describedby={ROW_KEYS_HINT_ID} className="block w-full">
            <caption className="sr-only">Feeds</caption>
            <thead role="rowgroup" className="block">
                <tr role="row" className={`${COLUMNS} rule-b`}>
                    <th scope="col" role="columnheader" className={`self-end py-2 pl-2 text-left ${SELECTION_CELL}`}>
                        <span className="flex min-h-9 items-center">
                            <SelectCheckbox label="Select every feed shown" data-select-all checked={selectAll.checked} mixed={selectAll.mixed} onChange={selectAll.onToggle} />
                        </span>
                    </th>
                    <SortHeader label="Feed" sort="name" current={query} onSort={onSort} />
                    <SortHeader label="Category" sort="category" current={query} onSort={onSort} className="max-md:hidden" />
                    <SortHeader label="Subscribed" sort="subscribed" current={query} onSort={onSort} className="max-xl:hidden" />
                    <SortHeader label="Status" sort="status" current={query} onSort={onSort} className="max-md:hidden" />
                    <th scope="col" role="columnheader">
                        <span className="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody role="rowgroup" className="block">
                {rows.map((feed) => (
                    <FeedRow
                        key={feed.id}
                        feed={feed}
                        isSelected={selected.has(feedKey(feed.id))}
                        isRenaming={kit.renameForm(feedKey(feed.id)) !== null}
                        isSelecting={isSelecting}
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

// Redrawn only when what it shows changes; the kit's handlers act on the latest state whenever they run. Ticking a row
// redraws only its tint and box: the cells sit in their own memo, so Select all over a thousand feeds stays quick.
const FeedRow = memo(
    function FeedRow({ feed, isSelected, kit, ...cells }: FeedRowProps) {
        const key = feedKey(feed.id);
        const onTap = useRowTap()(key);
        const { toggle } = useSettingsActions();

        return (
            <tr
                role="row"
                data-row-key={key}
                onClick={onTap}
                className={`${COLUMNS} ${OFF_SCREEN_SKIPPED} border-b border-rule-soft ${isSelected ? SELECTED_ROW : ROW_HOVER} ${onTap ? 'cursor-pointer' : ''}`}
            >
                <td role="cell" className={`py-2.5 pl-2 ${SELECTION_CELL}`}>
                    <SelectCheckbox label={`Select ${feed.title}`} checked={isSelected} onChange={() => toggle(key)} className="mt-0.5" />
                </td>
                <FeedCells feed={feed} kit={kit} {...cells} />
            </tr>
        );
    },
    (before, after) => before.isSelected === after.isSelected && sameCells(before, after),
);

const FeedCells = memo(function FeedCells({ feed, color, categoryName, destinations, kit, onMove }: Omit<FeedRowProps, 'isSelected'>) {
    const phoneDetail = (
        <span className="flex flex-wrap items-center gap-x-3 text-meta text-muted md:hidden">
            <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="field-dot fill-edge size-2.5 flex-none rounded-full" style={{ background: color }} />
                {categoryName}
            </span>
            <StatusMark feed={feed} />
        </span>
    );

    return (
        <>
            <td role="cell" className="min-w-0 py-2.5 pr-3">{kit.renameForm(feedKey(feed.id)) ?? <FeedLabel feed={feed} color={color} detail={phoneDetail} />}</td>
            <td role="cell" className="min-w-0 py-1.5 pr-3 max-md:hidden">
                <CategorySelect feed={feed} color={color} destinations={destinations} onMove={onMove} />
            </td>
            <td role="cell" className="py-2.5 pr-3 whitespace-nowrap text-muted max-xl:hidden">
                <SubscribedDate createdAt={feed.createdAt} />
            </td>
            <td role="cell" className="py-2.5 pr-3 whitespace-nowrap max-md:hidden">
                <StatusMark feed={feed} />
            </td>
            <td role="cell" className="py-0 pr-1 text-right lg:py-1.5 pointer-coarse:py-0">{kit.feedMenu(feed)}</td>
        </>
    );
}, sameCells);

// What a row's cells show; the kit is left out on purpose (see FeedRow).
function sameCells(before: Omit<FeedRowProps, 'isSelected'>, after: Omit<FeedRowProps, 'isSelected'>): boolean {
    return (
        before.feed === after.feed &&
        before.isRenaming === after.isRenaming &&
        before.isSelecting === after.isSelecting &&
        before.color === after.color &&
        before.categoryName === after.categoryName &&
        before.destinations === after.destinations
    );
}

// Until the pointer or focus reaches it, the select holds only the feed's own category: a table of many feeds would
// otherwise carry every category's option in every row.
function CategorySelect({ feed, color, destinations, onMove }: Pick<FeedRowProps, 'feed' | 'color' | 'destinations' | 'onMove'>) {
    const [isReached, setIsReached] = useState(false);
    const current = destinations.find((destination) => destination.id === feed.categoryId);
    const options = isReached ? destinations : current ? [current] : [];

    return (
        <QuietSelect
            label={`Category for ${feed.title}`}
            title={current?.name}
            value={feed.categoryId ?? UNCATEGORIZED}
            onChange={(event) => onMove(feed, event.target.value === UNCATEGORIZED ? null : event.target.value)}
            onPointerEnter={() => setIsReached(true)}
            onFocus={() => setIsReached(true)}
            lead={<span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: color }} />}
            className="w-full"
        >
            {options.map((destination) => (
                <option key={destination.id ?? UNCATEGORIZED} value={destination.id ?? UNCATEGORIZED}>
                    {destination.name}
                </option>
            ))}
        </QuietSelect>
    );
}
