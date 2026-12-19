'use client';

// The Categories view: one row per category, in the order the sort picks, with two of its feeds' icons, its tape and
// "N feeds" leading to them in the Feeds view.

import type { Subscription } from '@frontpage/shared';
import type { Route } from 'next';
import type { CategoryRow as CategoryRowData } from '../_lib/manager-view';
import { useDeferredValue } from 'react';
import { useSettings } from '../_lib/settings-store';
import { categoryKey } from '../_lib/focus-library-row';
import { ROW_KEYS_HINT_ID, useRowKeys } from '../_hooks/use-row-keys';
import { needsAttention } from '../../../_lib/feed-status';
import { CategoryRow } from './category-rows';
import type { RowKit } from './row-kit';

interface CategoriesListProps {
    rows: CategoryRowData[];
    feeds: Subscription[];
    kit: RowKit;
    feedsHref: (categoryId: string) => Route;
}

export function CategoriesList({ rows, feeds, kit, feedsHref }: CategoriesListProps) {
    const listRef = useRowKeys<HTMLUListElement>();
    // A tick paints the bar first and the rows a frame later: select all on 2,000 feeds is one long render.
    const selected = useDeferredValue(useSettings((state) => state.selected));
    const feedsOf = Map.groupBy(feeds, (feed) => feed.categoryId);
    const search = useDeferredValue(useSettings((state) => state.search));

    return (
        <ul ref={listRef} aria-label="Categories" aria-describedby={ROW_KEYS_HINT_ID} className="lib">
            {rows.map(({ category }) => {
                const own = feedsOf.get(category.id) ?? [];

                return (
                    <CategoryRow
                        key={category.id}
                        category={category}
                        feeds={own}
                        attention={own.filter(needsAttention).length}
                        layout={kit.layoutOf({ kind: 'category', id: category.id })}
                        isSelected={selected.has(categoryKey(category.id))}
                        search={search}
                        kit={kit}
                        feedsHref={feedsHref}
                    />
                );
            })}
        </ul>
    );
}
