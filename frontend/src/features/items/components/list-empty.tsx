// What a list with no articles shows: why, in the list's own name, and the way to fill it, or what to read next.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyPage } from '@/components/feedback/empty-page';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SUBSCRIPTIONS_PAGE, subscriptionsMoveIntoHref } from '@/lib/routes';
import { isWebUrl, siteHost } from '@/lib/web-url';
import type { EmptyKind } from '../list-empty-kind';
import { ListAllRead, type NextUp } from './list-all-read';

interface ListEmptyProps {
    // The Add feed button, which the empty states that ask for a feed draw (the reader's own, passed in).
    addFeed?: ReactNode;
    // What a reader without any feeds sees on the front page, in place of the plain card (the app's own, passed in).
    noFeeds?: ReactNode;
    kind: EmptyKind;
    name: string;
    // The page's colour as CSS: no sticker wears it, so none can pass for the category.
    pageColor: string;
    // A feed's own site, offered while it waits for articles; only an http(s) address becomes a link.
    siteUrl?: string | null;
    // A feed that can't be read: the problem box above has the way out, so no timing promise and no second site link.
    isBroken?: boolean;
    // A real category's id: "Move feeds here" then opens Settings ready to move feeds into it. Never Uncategorized's.
    categoryId?: string;
    // Whether Uncategorized holds feeds, so that link can show just those.
    hasUncategorized?: boolean;
    // Caught up: nothing anywhere is unread, or the next category that has some.
    isEverythingRead?: boolean;
    nextUp?: NextUp;
    // Turns the "Unread" filter off (caught up).
    onShowAll?: () => void;
    // A guest's list: the catalogue's feeds, so waiting never talks of feeds just added.
    isGuest?: boolean;
}

const SITE_LINK = 'inline-flex min-h-11 items-center gap-1 font-semibold text-ui underline decoration-1 underline-offset-4 hover:decoration-2';

export function ListEmpty({
    addFeed, noFeeds, kind, name, pageColor, siteUrl, isBroken = false, categoryId, hasUncategorized = false,
    onShowAll, isGuest, isEverythingRead = false, nextUp,
}: ListEmptyProps) {
    const site = !isBroken && isWebUrl(siteUrl) && (
        <a href={siteUrl} target="_blank" rel="noopener noreferrer" className={SITE_LINK}>
            Open {siteHost(siteUrl)}
            <span className="sr-only"> (opens in new tab)</span>
            <Icon name="visit" size="inline" />
        </a>
    );

    switch (kind) {
        case 'caught-up':
            return <ListAllRead name={isEverythingRead ? null : name} nextUp={nextUp} onShowAll={onShowAll} />;
        case 'no-feeds':
            return noFeeds ?? (
                <EmptyPage title="Nothing to Read Yet" line="Add a site you like, and its new articles land here." icon="add-feed" color="leaf" pageColor={pageColor} hasRows>
                    {addFeed}
                </EmptyPage>
            );
        case 'empty-category':
            return (
                <EmptyPage title={`No Feeds in ${name} Yet`} line="Add a feed, or move a few over from another category." icon="categories" color="lilac" pageColor={pageColor} hasRows>
                    {addFeed}
                    <Link
                        href={categoryId ? subscriptionsMoveIntoHref(categoryId, { onlyUncategorized: hasUncategorized }) : SUBSCRIPTIONS_PAGE}
                        className={buttonClassName('secondary', 'justify-center max-sm:w-full')}
                    >
                        Move Feeds Here
                    </Link>
                </EmptyPage>
            );
        case 'all-filed':
            return <EmptyPage title="Everything’s Filed" line="Every feed has a home. Any you don’t sort will wait here." icon="mark-read" color="leaf" pageColor={pageColor} />;
        case 'waiting':
            return (
                <EmptyPage title="No Articles Yet" line={waitingLine(isBroken, isGuest)} icon="refresh" color="aqua" pageColor={pageColor} hasRows>
                    {site}
                </EmptyPage>
            );
        case 'quiet':
            return (
                <EmptyPage title="Nothing in the Last 30 Days" line={`${name} has gone quiet. When it posts again, you’ll see it here.`} icon="calendar" color="tangerine" pageColor={pageColor} hasRows>
                    {site}
                </EmptyPage>
            );
    }
}

function waitingLine(isBroken: boolean, isGuest = false): string {
    if (isBroken)
        return 'Once this feed works again, its articles will show up here.';

    return isGuest ? 'New articles will show up here as their sites post them.' : 'New feeds can take a few minutes to settle in. We check about every 15 minutes.';
}
