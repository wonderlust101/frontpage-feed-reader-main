'use client';

// Above an article: Back to its list, then the trail to the article's category (and feed, on a feed's list). Back goes
// back in history when this tab opened the article from that list (keeping its scroll), else it links to the list (D7).

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import { Trail } from '@/components/ui/trail';
import type { ItemScope } from '@/features/items/items-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { READER_HOME, readerCategoryHref, readerFeedHref, readerListHref } from '@/lib/routes';
import { useCategory } from '../_hooks/use-reader-list';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';

interface ReaderBackRowProps {
    scope: ItemScope;
    // The article on screen: Back goes back in history only when this tab's row (or steps from it) led here.
    itemId: string;
    // The article's own category (null: Uncategorized); undefined when there's no article to say, so the list's shows.
    categoryId?: string | null;
}

export function ReaderBackRow({ scope, itemId, categoryId }: ReaderBackRowProps) {
    const router = useRouter();
    const readerNav = useReaderNavStore();
    const { data: subscriptions } = useQuery(subscriptionsQuery);
    const feed = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const category = useCategory(categoryId !== undefined ? categoryId : scope.kind === 'category' ? scope.id : feed?.categoryId);
    const listHref = readerListHref(scope);

    function back(event: MouseEvent<HTMLAnchorElement>) {
        const nav = readerNav.getState();

        if (!isPlainClick(event) || nav.openedFrom?.href !== listHref || nav.openedFrom.itemId !== itemId)
            return;

        event.preventDefault();
        nav.setOpenedFrom(null);
        router.back();
    }

    return (
        <div className="-ml-3 flex min-w-0 flex-wrap items-center gap-x-1.5">
            <Link href={listHref} onClick={back} className="flex min-h-11 items-center gap-2 rounded-toggle px-3 text-ui font-semibold hover:bg-ink/6 lg:min-h-10">
                <Icon name="back" size="inline" />
                Back
            </Link>
            <span aria-hidden="true" className="mr-2.5 h-5.5 w-px bg-rule" />
            <Trail
                home={READER_HOME}
                category={category && { ...category, href: readerCategoryHref(category.id) }}
                feed={feed && { id: feed.feedId, title: feed.title, iconUrl: feed.iconUrl, href: readerFeedHref(feed.feedId) }}
            />
        </div>
    );
}
