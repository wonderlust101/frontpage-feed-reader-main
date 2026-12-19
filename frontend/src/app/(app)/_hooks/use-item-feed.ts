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

            return found && { id: found.id, name: found.name, color: found.color };
        },
    });
    const preset = fieldOrNone(category?.color);
    // The source's colour: a guest's is the device's own choice, as the list header's is.
    const field = category ? { ...preset, color: source.categoryColor(category) } : preset;

    return { feed, title: feed?.title ?? item.feed.title, categoryId, category, field };
}
