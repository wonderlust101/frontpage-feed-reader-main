'use client';

// An article's feed as the reader's lists hold it now (its live name and category), and that category's name and colour.
// One lookup for the byline, Media and Cards, so a rename, retry or move shows the same in every view.

import type { ItemSummary } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { fieldOrNone } from '@/features/categories/fields';
import { useLibrarySource } from '../_lib/library-source';

export function useItemFeed(item: ItemSummary) {
    const source = useLibrarySource();
    // Selected, and kept equal across reads, so a change elsewhere in the lists (an unread count) doesn't draw the row again.
    const { data: feed } = useQuery({ ...source.subscriptions, select: (list) => list.subscriptions.find((entry) => entry.feedId === item.feed.id) });
    // The live list's category once the feed is there (a move shows at once), else the article's copy.
    const categoryId = feed ? feed.categoryId : item.feed.categoryId;
    const { data: category } = useQuery({
        ...source.categories,
        select: (list) => {
            const found = categoryId === null ? undefined : list.categories.find((entry) => entry.id === categoryId);

            return found && { name: found.name, color: found.color };
        },
    });

    return { feed, title: feed?.title ?? item.feed.title, categoryId, category, field: fieldOrNone(category?.color) };
}
