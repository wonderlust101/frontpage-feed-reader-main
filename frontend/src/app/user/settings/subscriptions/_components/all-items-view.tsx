'use client';

// All items: every category as a tinted row with its feeds nested under it, Uncategorized last. A category's box selects
// the category alone, never its feeds. Categories fold away with their chevron; an empty one offers a quiet Delete.
// Rows off screen skip rendering (content-visibility), which keeps a long library quick without a virtual list.

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { categoryKey, feedKey, plural, type LibraryCategory, type LibraryGroup } from '@/features/subscriptions/library-view';
import { CategoryLabel, FeedLabel, SELECTED_ROW, SELECTION_BOX, StatusMark, type RowKit } from './library-rows';

type AllItemsViewProps = {
    groups: LibraryGroup[];
    kit: RowKit;
    isExpanded: (groupKey: string) => boolean;
    onToggleExpanded: (groupKey: string) => void;
    onDeleteEmpty: (category: LibraryCategory) => void;
    uncategorizedName: string;
};

const ROW = 'flex min-h-12 items-start gap-3 border-b border-rule-soft px-2 py-2.5 [contain-intrinsic-size:auto_3rem] [content-visibility:auto]';

export function AllItemsView({ groups, kit, isExpanded, onToggleExpanded, onDeleteEmpty, uncategorizedName }: AllItemsViewProps) {
    return (
        <ul aria-label="Categories and their feeds" className="border-t-[1.5px] border-ink">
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
    const isSelected = category !== null && kit.isSelected(groupKey);

    return (
        <li>
            <div className={`${ROW} font-semibold ${isSelected ? SELECTED_ROW : 'bg-ground-2/50'}`}>
                <span className={`mt-0.5 size-5 flex-none place-items-center ${category ? `grid ${SELECTION_BOX}` : 'max-md:hidden'}`}>
                    {category && <SelectCheckbox label={`Select ${category.name}`} checked={isSelected} onChange={() => kit.toggle(groupKey)} />}
                </span>
                {feeds.length > 0 ? (
                    <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={listId}
                        onClick={() => onToggleExpanded(groupKey)}
                        className="-my-1.5 grid size-8 flex-none place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:size-11"
                    >
                        <Icon name={isOpen ? 'expand' : 'next'} size="inline" />
                        <span className="sr-only">
                            {isOpen ? 'Hide' : 'Show'} feeds in {name}
                        </span>
                    </button>
                ) : (
                    <span aria-hidden="true" className="w-8 flex-none" />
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
                </span>
                {category && feedCount === 0 && (
                    <Button variant="quiet" onClick={() => onDeleteEmpty(category)} className="-my-2.5 text-meta! font-medium text-ink-2 max-md:hidden">
                        Delete
                        <span className="sr-only"> {category.name}</span>
                    </Button>
                )}
                <span className="flex-none text-meta font-medium text-muted">{plural(feedCount, 'feed', 'feeds')}</span>
                <span className="-my-2 w-11 flex-none text-right lg:w-8">{category && kit.categoryMenu(category)}</span>
            </div>
            {isOpen && (
                <ul id={listId} aria-label={`Feeds in ${name}`}>
                    {feeds.map((feed) => {
                        const key = feedKey(feed.id);
                        const isFeedSelected = kit.isSelected(key);

                        return (
                            <li key={feed.id} className={`${ROW} md:pl-12 ${isFeedSelected ? SELECTED_ROW : ''}`}>
                                <span className={`mt-0.5 size-5 flex-none place-items-center ${SELECTION_BOX} grid`}>
                                    <SelectCheckbox label={`Select ${feed.title}`} checked={isFeedSelected} onChange={() => kit.toggle(key)} />
                                </span>
                                <span className="min-w-0 flex-1">{kit.renameForm(key) ?? <FeedLabel feed={feed} color={kit.fieldColor(feed.categoryId)} />}</span>
                                <span className="mt-0.5 flex-none">
                                    <StatusMark feed={feed} />
                                </span>
                                <span className="-my-2 w-11 flex-none text-right lg:w-8">{kit.feedMenu(feed)}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </li>
    );
}
