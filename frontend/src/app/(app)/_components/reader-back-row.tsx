'use client';

// Above an article: Back to its list, then the trail to the article's category (and feed, on a feed's own list). Back goes
// back in history when this tab opened the article from that list (keeping its scroll), else it links to the list (D7).

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { Trail } from '@/components/ui/trail';
import type { ItemScope } from '@/features/items/items-query';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useCategory } from '../_hooks/use-reader-list';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { useLibrarySource } from '../_lib/library-source';

interface ReaderBackRowProps {
    scope: ItemScope;
    // The article on screen: Back goes back in history only when this tab's row (or steps from it) led here.
    shortId: string;
    // The article's own category (null: Uncategorized); undefined when there's no article to say, so the list's shows.
    categoryId?: string | null;
    // In the docked bar, a nav of its own: the trail is then no landmark.
    inBar?: boolean;
    // On the page: Aa and ⋯, beside Back on a phone and at the row's end from sm (they wrap rather than run off the edge).
    controls?: ReactNode;
}

interface ReaderBackLinkProps {
    scope: ItemScope;
    shortId: string;
    className: string;
}

const ALL_ITEMS = { kind: 'all' } as const;

export function ReaderBackRow({ scope, shortId, categoryId, inBar = false, controls }: ReaderBackRowProps) {
    const source = useLibrarySource();
    const { places } = source;
    const { data: subscriptions } = useQuery(source.subscriptions);
    const feed = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const category = useCategory(categoryId !== undefined ? categoryId : scope.kind === 'category' ? scope.id : feed?.categoryId);
    const trailFeed = places.back === null ? feed : undefined;

    // Aa and ⋯ in the DOM where they show: beside Back below sm (the trail wraps under both), at the row's end from sm.
    // Until the screen is known they sit beside Back, and sm:order-last draws them at the end meanwhile.
    const isWide = useMediaQuery('(width >= 40rem)', false);
    const slot = controls && <div className="ml-auto flex flex-none sm:order-last">{controls}</div>;
    const stack = controls ? 'max-sm:flex-wrap max-sm:gap-y-0' : 'max-sm:flex-col max-sm:items-start';

    return (
        // Below sm there is no room for both on one line, and a wrapped row left the divider hanging after Back: Back takes
        // its own line (with Aa and ⋯ at its end, which wrap under it when even that is too narrow) and the trail one line
        // under it, cut short at its end, lined up with Back's text. Stacked, the trail's 44px touch area grows downward
        // only, so it never takes the bottom of Back's.
        <div className={`-ml-3 flex min-w-0 flex-nowrap items-center gap-x-1.5 ${inBar ? '' : stack}`}>
            <ReaderBackLink scope={scope} shortId={shortId} className="min-h-11 flex-none rounded-toggle px-3 hover:bg-ink/6 lg:min-h-10" />
            {!isWide && slot}
            <span aria-hidden="true" className={`mr-2.5 h-5.5 w-px flex-none bg-rule max-sm:hidden ${inBar ? CRAMPED_BAR_HIDES : ''}`} />
            <div className={`min-w-0 ${inBar ? `${ONE_LINE_TRAIL} ${CRAMPED_BAR_HIDES}` : `${PAGE_TRAIL} max-sm:basis-full`}`}>
                <Trail
                    home={places.list(ALL_ITEMS)}
                    start={places.back === null ? undefined : { name: places.back, icon: 'website' }}
                    category={category && { ...category, href: places.category(category.slug) }}
                    feed={trailFeed && { id: trailFeed.feedId, title: trailFeed.title, iconUrl: trailFeed.iconUrl, href: places.feed(trailFeed.slug) }}
                    landmark={!inBar}
                />
            </div>
            {isWide && slot}
        </div>
    );
}

// The trail is always one line, its category and feed cut short when it runs long (only All Items keeps its width), so a
// long name can't wrap it (a wrapped trail left the divider hanging) or push the page wider than a phone. Below sm it
// sits under Back, its touch area growing downward only, clear of Back's. Written out whole: Tailwind builds only
// literals.
const ONE_LINE_TRAIL = '[&_li]:whitespace-nowrap [&_li:first-child]:shrink-0 [&_ol]:flex-nowrap';
const PAGE_TRAIL =
    'max-sm:max-w-full max-sm:pl-3 max-sm:[&_li]:whitespace-nowrap max-sm:[&_li:first-child]:shrink-0 max-sm:[&_ol]:flex-nowrap max-sm:pointer-coarse:[&_a]:before:top-0 max-sm:pointer-coarse:[&_a]:before:-bottom-5 sm:[&_li]:whitespace-nowrap sm:[&_li:first-child]:shrink-0 sm:[&_ol]:flex-nowrap';

// In a cramped docked bar (by its width in em) the trail goes first.
const CRAMPED_BAR_HIDES = '@max-[34em]/bar:hidden';

// Back on its own (the phone bar has it too), with the same history rule. Its word stays in its name where only the
// arrow shows (the caller hides the span).
export function ReaderBackLink({ scope, shortId, className }: ReaderBackLinkProps) {
    const router = useRouter();
    const readerNav = useReaderNavStore();
    const listHref = useLibrarySource().places.list(scope);

    function back(event: MouseEvent<HTMLAnchorElement>) {
        const nav = readerNav.getState();

        if (!isPlainClick(event) || nav.openedFrom?.href !== listHref || nav.openedFrom.shortId !== shortId)
            return;

        event.preventDefault();
        nav.setOpenedFrom(null);
        nav.setReturnTo(shortId);
        router.back();
    }

    return (
        <Link href={listHref} onClick={back} className={`flex items-center gap-2 text-ui font-semibold ${className}`}>
            <Icon name="back" size="inline" />
            <span>Back</span>
        </Link>
    );
}
