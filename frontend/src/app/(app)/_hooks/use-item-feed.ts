'use client';

// An article's feed as the reader's lists hold it now (its live name and category), and that category's name and colour.
// One lookup for the byline, Media and Cards, so a rename, retry or move shows the same in every view.

import { UNCATEGORIZED, type ItemSummary } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, use } from 'react';
import { fieldOrNone, type Field } from '@/features/categories/fields';
import { useLibrarySource } from '../_lib/library-source';

// The colors a guest chose on this device, by category, read once by their shell; a reader has none.
export const GuestFieldsContext = createContext<Record<string, Field>>({});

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

            return found && { id: found.id, slug: found.slug, name: found.name, color: found.color };
        },
    });
    const guestFields = use(GuestFieldsContext);
    const preset = fieldOrNone(category?.color);
    const chosen = (source.isGuest && category && guestFields[category.id]) || preset;
    // The source's colour (a guest's CSS variable, as the list header's), and the id of the choice, so No color is ink.
    const field = category ? { ...chosen, color: source.categoryColor(category) } : preset;

    // The addresses as the live lists have them, so a rename shows in links at once; a category's once it loads.
    const feedSlug = feed?.slug ?? item.feed.slug;
    const categorySlug = categoryId === null ? UNCATEGORIZED : category?.slug;

    return { feed, title: feed?.title ?? item.feed.title, feedSlug, categoryId, categorySlug, category, field };
}
