'use client';

// All items: every category as a tinted row with its feeds nested under it, Uncategorized last. A category's box selects
// the category alone, never its feeds. Categories fold away with their chevron; an empty one offers a quiet Delete.
// Groups from the tenth on skip rendering while off screen (content-visibility): a long library stays quick, and what
// shows on arrival is drawn in full, so nothing shifts as it loads.

import type { Subscription } from '@frontpage/shared';
import { memo, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { categoryKey, feedKey, plural, type LibraryCategory, type LibraryGroup } from '@/features/subscriptions/library-view';
import { useSettings, useSettingsActions } from '../_lib/settings-store';
import { CategoryLabel, FeedLabel, ROW_HOVER, SELECTED_ROW, SELECTION_BOX, StatusMark, useRowTap, type RowKit } from './library-rows';
import { ROW_KEYS_HINT_ID, useRowKeys } from './use-row-keys';

type AllItemsViewProps = {
    groups: LibraryGroup[];
    kit: RowKit;
    isExpanded: (groupKey: string) => boolean;
    onToggleExpanded: (groupKey: string) => void;
    onDeleteEmpty: (category: LibraryCategory) => void;
    uncategorizedName: string;
};

const ROW = 'flex min-h-12 items-start gap-3 border-b border-rule-soft px-2 py-2.5';

// "⋯" centred on the row's first line: 44px tall below lg and on touch, 32px from lg.
const MENU_SLOT = 'w-11 flex-none -my-2.5 text-right lg:-my-1 lg:w-8 pointer-coarse:-my-2.5 pointer-coarse:w-11';

export function AllItemsView({ groups, kit, isExpanded, onToggleExpanded, onDeleteEmpty, uncategorizedName }: AllItemsViewProps) {
    const listRef = useRowKeys<HTMLUListElement>();

    return (
        <ul ref={listRef} aria-label="Categories and their feeds" aria-describedby={ROW_KEYS_HINT_ID} className="rule-t">
            {groups.map((group) => (
                <Group
                    key={group.category?.id ?? 'uncategorized'}
                    group={group}
                    kit={kit}
                    isExpanded={isExpanded}
                    onToggleExpanded={onToggleExpanded}
                    onDeleteEmpty={onDeleteEmpty}
                    uncategorizedName={uncategorizedName}
                />
            ))}
        </ul>
    );
}

function Group({ group, kit, isExpanded, onToggleExpanded, onDeleteEmpty, uncategorizedName }: { group: LibraryGroup } & Omit<AllItemsViewProps, 'groups'>) {
    const listId = useId();
    const { category, feeds, feedCount } = group;
    const groupKey = category ? categoryKey(category.id) : 'uncategorized';
    const name = category?.name ?? uncategorizedName;
    const isOpen = feeds.length > 0 && isExpanded(groupKey);
    const selected = useSettings((state) => state.selected);
    const isSelecting = useSettings((state) => state.isSelecting);
    const rowTap = useRowTap();
    const { toggle } = useSettingsActions();
    const isSelected = category !== null && selected.has(groupKey);
    const onTap = category ? rowTap(groupKey) : undefined;
    const count = plural(feedCount, 'feed', 'feeds');

    return (
        <li className="[&:nth-child(n+10)]:[contain-intrinsic-size:auto_12rem] [&:nth-child(n+10)]:[content-visibility:auto]">
            <div data-row-key={groupKey} onClick={onTap} className={`${ROW} font-semibold ${isSelected ? SELECTED_ROW : `bg-ground-2/50 ${ROW_HOVER}`} ${onTap ? 'cursor-pointer' : ''}`}>
                <span className={`mt-0.5 size-5 flex-none place-items-center ${category ? `grid ${SELECTION_BOX}` : 'max-md:hidden'}`}>
                    {category && <SelectCheckbox label={`Select ${category.name}`} checked={isSelected} onChange={() => toggle(groupKey)} />}
                </span>
                {feeds.length > 0 ? (
                    <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={listId}
                        onClick={() => onToggleExpanded(groupKey)}
                        className="-my-1 grid size-8 flex-none place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:-mx-2 pointer-coarse:-my-2.5 pointer-coarse:size-11"
                    >
                        <Icon name={isOpen ? 'expand' : 'next'} size="inline" />
                        <span className="sr-only">
                            {isOpen ? 'Hide' : 'Show'} feeds in {name}
                        </span>
                    </button>
                ) : (
                    <span aria-hidden="true" className="w-8 flex-none pointer-coarse:w-7" />
                )}
                <span className="min-w-0 flex-1">
                    {(category && kit.renameForm(groupKey)) ??
                        (category ? (
                            <CategoryLabel name={category.name} color={kit.fieldColor(category.id)} isPinned={category.pinPosition !== null} />
                        ) : (
                            <span className="flex items-center gap-2.5">
                                <Icon name="empty-inbox" size="inline" className="text-ink-2" />
                                {uncategorizedName}
                            </span>
                        ))}
                    {/* On a phone the count goes under the name, so a long name keeps the row's width. */}
                    <span className="block text-meta font-medium text-muted tabular-nums md:hidden">{count}</span>
                </span>
                {category && feedCount === 0 && (
                    <Button variant="quiet" size="compact" onClick={() => onDeleteEmpty(category)} className="-my-1.5 font-medium text-ink-2 max-md:hidden">
                        Delete
                        <span className="sr-only"> {category.name}</span>
                    </Button>
                )}
                <span className="flex-none text-meta leading-6 font-medium text-muted tabular-nums max-md:hidden">{count}</span>
                <span className={MENU_SLOT}>{category && kit.categoryMenu(category)}</span>
            </div>
            {isOpen && (
                <ul id={listId} aria-label={`Feeds in ${name}`}>
                    {feeds.map((feed) => {
                        const key = feedKey(feed.id);

                        return (
                            <FeedItem
                                key={feed.id}
                                feed={feed}
                                isSelected={selected.has(key)}
                                isRenaming={kit.renameForm(key) !== null}
                                isSelecting={isSelecting}
                                color={kit.fieldColor(feed.categoryId)}
                                kit={kit}
                            />
                        );
                    })}
                </ul>
            )}
        </li>
    );
}

type FeedItemProps = { feed: Subscription; isSelected: boolean; isRenaming: boolean; isSelecting: boolean; color: string; kit: RowKit };

// A nested feed, redrawn only when what it shows changes (the kit's handlers act on the latest state whenever they run).
// Ticking it redraws only its tint and box, so Select all over a long library stays quick.
const FeedItem = memo(
    function FeedItem({ feed, isSelected, kit, ...content }: FeedItemProps) {
        const key = feedKey(feed.id);
        const onTap = useRowTap()(key);
        const { toggle } = useSettingsActions();

        return (
            <li data-row-key={key} onClick={onTap} className={`${ROW} md:pl-12 ${isSelected ? SELECTED_ROW : ROW_HOVER} ${onTap ? 'cursor-pointer' : ''}`}>
                <span className={`mt-0.5 size-5 flex-none place-items-center ${SELECTION_BOX} grid`}>
                    <SelectCheckbox label={`Select ${feed.title}`} checked={isSelected} onChange={() => toggle(key)} />
                </span>
                <FeedItemContent feed={feed} kit={kit} {...content} />
            </li>
        );
    },
    (before, after) => before.isSelected === after.isSelected && sameContent(before, after),
);

const FeedItemContent = memo(function FeedItemContent({ feed, color, kit }: Omit<FeedItemProps, 'isSelected'>) {
    return (
        <>
            <span className="min-w-0 flex-1">{kit.renameForm(feedKey(feed.id)) ?? <FeedLabel feed={feed} color={color} />}</span>
            <span className="mt-0.5 flex-none">
                <StatusMark feed={feed} />
            </span>
            <span className={MENU_SLOT}>{kit.feedMenu(feed)}</span>
        </>
    );
}, sameContent);

function sameContent(before: Omit<FeedItemProps, 'isSelected'>, after: Omit<FeedItemProps, 'isSelected'>): boolean {
    return before.feed === after.feed && before.isRenaming === after.isRenaming && before.isSelecting === after.isSelecting && before.color === after.color;
}
