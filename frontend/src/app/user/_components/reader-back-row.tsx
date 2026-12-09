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
    // In the docked bar, a nav of its own: the trail is then no landmark.
    inBar?: boolean;
}

interface ReaderBackLinkProps {
    scope: ItemScope;
    itemId: string;
    className: string;
}

export function ReaderBackRow({ scope, itemId, categoryId, inBar = false }: ReaderBackRowProps) {
    const { data: subscriptions } = useQuery(subscriptionsQuery);
    const feed = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const category = useCategory(categoryId !== undefined ? categoryId : scope.kind === 'category' ? scope.id : feed?.categoryId);

    return (
        // Below sm there is no room for both on one line, and a wrapped row left the divider hanging after Back: Back takes
        // its own line and the trail one line under it, cut short at its end, lined up with Back's text. Stacked, the trail's
        // 44px touch area grows downward only, so it never takes the bottom of Back's.
        // In the docked bar (52px tall) the row never wraps either: the trail stays on one line, its last crumbs cut short.
        <div className={`-ml-3 flex min-w-0 items-center gap-x-1.5 ${inBar ? 'flex-nowrap' : 'flex-wrap max-sm:flex-col max-sm:items-start'}`}>
            <ReaderBackLink scope={scope} itemId={itemId} className="min-h-11 flex-none rounded-toggle px-3 hover:bg-ink/6 lg:min-h-10" />
            <span aria-hidden="true" className="mr-2.5 h-5.5 w-px flex-none bg-rule max-sm:hidden" />
            <div className={`min-w-0 ${inBar ? ONE_LINE_TRAIL : STACKED_TRAIL}`}>
                <Trail
                    home={READER_HOME}
                    category={category && { ...category, href: readerCategoryHref(category.id) }}
                    feed={feed && { id: feed.feedId, title: feed.title, iconUrl: feed.iconUrl, href: readerFeedHref(feed.feedId) }}
                    landmark={!inBar}
                />
            </div>
        </div>
    );
}

// The trail on one line, its later crumbs giving way. In the bar both the category and the feed can be cut short (a long
// pair once squeezed the title away); on the page below sm (stacked under Back, its touch area growing downward only,
// clear of Back's) only the last one is. Written out whole: Tailwind builds only literals.
const ONE_LINE_TRAIL = '[&_li]:whitespace-nowrap [&_li:first-child]:shrink-0 [&_ol]:flex-nowrap';
const STACKED_TRAIL =
    'max-sm:max-w-full max-sm:pl-3 max-sm:[&_li]:whitespace-nowrap max-sm:[&_li:not(:last-child)]:shrink-0 max-sm:[&_ol]:flex-nowrap max-sm:pointer-coarse:[&_a]:before:top-0 max-sm:pointer-coarse:[&_a]:before:-bottom-5';

// Back on its own (the phone bar has it too), with the same history rule.
export function ReaderBackLink({ scope, itemId, className }: ReaderBackLinkProps) {
    const router = useRouter();
    const readerNav = useReaderNavStore();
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
        <Link href={listHref} onClick={back} className={`flex items-center gap-2 text-ui font-semibold ${className}`}>
            <Icon name="back" size="inline" />
            Back
        </Link>
    );
}
