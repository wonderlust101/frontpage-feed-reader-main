'use client';

// The Feeds view: every feed once, flat, each row's quiet line led by its category's tag. Moving one feed is in its ⋯
// menu, or Select for several.

import type { Subscription } from '@frontpage/shared';
import { useDeferredValue } from 'react';
import { useSettings } from '../_lib/settings-store';
import { feedKey } from '../_lib/focus-library-row';
import { ROW_KEYS_HINT_ID, useRowKeys } from '../_hooks/use-row-keys';
import { FeedRow } from './feed-row';
import type { RowKit } from './row-kit';

interface FeedsListProps {
    rows: Subscription[];
    kit: RowKit;
    // Each category's colour id by its id, for the rows' tags.
    colorOf: (categoryId: string | null) => string | null;
}

// shortcut: no virtual list; rows are memoised and skipped off screen (content-visibility), which stays quick to the
// 2000-feed limit; past that, virtualise the rows.
export function FeedsList({ rows, kit, colorOf }: FeedsListProps) {
    const listRef = useRowKeys<HTMLUListElement>();
    // A tick paints the bar first and the rows a frame later: select all on 2,000 feeds is one long render.
    const selected = useDeferredValue(useSettings((state) => state.selected));
    const arrivedKey = useSettings((state) => state.arrivedKey);
    const search = useDeferredValue(useSettings((state) => state.search));

    return (
        <ul ref={listRef} aria-label="Feeds" aria-describedby={ROW_KEYS_HINT_ID} className="lib lib-step lib-flat">
            {rows.map((feed) => (
                <FeedRow
                    key={feed.id}
                    feed={feed}
                    unread={kit.unreadOf(feed.feedId)}
                    layout={kit.layoutOf({ kind: 'feed', id: feed.feedId })}
                    isSelected={selected.has(feedKey(feed.id))}
                    isArrived={arrivedKey === feedKey(feed.id)}
                    isRenaming={kit.renameForm(feedKey(feed.id)) !== null}
                    color={kit.fieldColor(feed.categoryId)}
                    tag={{ name: kit.categoryName(feed.categoryId), color: colorOf(feed.categoryId), isUncategorized: feed.categoryId === null }}
                    destinations={kit.destinations}
                    search={search}
                    kit={kit}
                />
            ))}
        </ul>
    );
}
