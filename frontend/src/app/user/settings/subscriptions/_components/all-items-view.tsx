'use client';

// All items: each category's tape heading with its feeds under it, Uncategorized last; a category's box selects it alone.
// Groups from the tenth on skip rendering off screen (content-visibility), so a long library stays quick.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { LibraryGroup } from '../_lib/manager-view';
import { useSettings } from '../_lib/settings-store';
import { categoryKey, feedKey } from '../_lib/focus-library-row';
import { ROW_KEYS_HINT_ID, useRowKeys } from '../_hooks/use-row-keys';
import { needsAttention } from '../../../_lib/feed-status';
import { CategoryHeading } from './category-rows';
import { FeedRow } from './feed-row';
import type { RowKit } from './row-kit';

interface AllItemsViewProps {
    groups: LibraryGroup[];
    kit: RowKit;
    // Uncategorized's unread count, which no category row carries.
    uncategorizedUnread: number;
}

export function AllItemsView({ groups, kit, uncategorizedUnread }: AllItemsViewProps) {
    const listRef = useRowKeys<HTMLUListElement>();
    const selected = useSettings((state) => state.selected);
    const arrivedKey = useSettings((state) => state.arrivedKey);

    return (
        <ul ref={listRef} aria-label="Categories and their feeds" aria-describedby={ROW_KEYS_HINT_ID} className="lib">
            {groups.map(({ category, feeds, feedCount }) => {
                const name = category?.name ?? kit.categoryName(null);

                return (
                    <li key={category?.id ?? UNCATEGORIZED} className="lib-group [&:nth-child(n+10)]:[contain-intrinsic-size:auto_12rem] [&:nth-child(n+10)]:[content-visibility:auto]">
                        <CategoryHeading
                            category={category}
                            feedCount={feedCount}
                            attention={feeds.filter(needsAttention).length}
                            unread={category?.unread ?? uncategorizedUnread}
                            layout={kit.layoutOf({ kind: 'category', id: category?.id ?? UNCATEGORIZED })}
                            isSelected={category !== null && selected.has(categoryKey(category.id))}
                            kit={kit}
                        />
                        {feeds.length > 0 && (
                            <ul aria-label={`Feeds in ${name}`} className="lib-step">
                                {feeds.map((feed) => (
                                    <FeedRow
                                        key={feed.id}
                                        feed={feed}
                                        unread={kit.unreadOf(feed.feedId)}
                                        layout={kit.layoutOf({ kind: 'feed', id: feed.feedId })}
                                        isSelected={selected.has(feedKey(feed.id))}
                                        isArrived={arrivedKey === feedKey(feed.id)}
                                        isRenaming={kit.renameForm(feedKey(feed.id)) !== null}
                                        color={kit.fieldColor(feed.categoryId)}
                                        tag={null}
                                        destinations={kit.destinations}
                                        kit={kit}
                                    />
                                ))}
                            </ul>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
