// What the reader's search finds beyond their own: up to 5 of Discover's feeds they don't follow, and Add Feed for an address.

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { DiscoverSearch } from '@/components/app-shell/search/search-results';
import { findGuestCategory, guestCategoryColor } from '@/features/categories/guest-categories';
import { catalogueQuery } from '@/features/discover/catalogue-query';
import { looksLikeAddress, matchFeeds } from '@/features/discover/match-feeds';
import { hostOf } from '@/features/subscriptions/components/subscribe-problem';
import { discoverFeedHref } from '@/lib/routes';
import { addFeedCommand, type OpenAddFeed } from '../_components/add-feed';

const SHOWN = 5;

export function useDiscoverSearch(openAddFeed: OpenAddFeed, followed: string[]): DiscoverSearch {
    const [isWanted, setWanted] = useState(false);
    const { data, isLoading, isError, errorUpdateCount, refetch } = useQuery({ ...catalogueQuery, enabled: isWanted, retry: false });

    function addressCommand(text: string) {
        const host = looksLikeAddress(text) ? hostOf(text) : null;

        if (!host)
            return undefined;

        // Its keyword is the text itself, so the palette's filter keeps it.
        return { ...addFeedCommand(() => openAddFeed({ address: text })), label: `Add Feed from ${host}`, keywords: [text] };
    }

    function find(query: string) {
        const open = (data?.feeds ?? []).filter((feed) => !followed.includes(feed.id));
        const feeds = matchFeeds(open, query, SHOWN).map((feed) => {
            const category = findGuestCategory(feed.categoryId);

            return {
                href: discoverFeedHref(feed.slug),
                name: feed.title,
                detail: [category?.name, feed.description].filter(Boolean).join(' · '),
                color: category && guestCategoryColor(category),
                iconUrl: feed.iconUrl,
            };
        });

        // Only the first read is waited for: another try must not blank what search says on each letter.
        return { address: addressCommand(query), feeds, isLoading: isLoading && errorUpdateCount === 0 };
    }

    function want() {
        setWanted(true);

        if (isError)
            void refetch();
    }

    return { want, find };
}
