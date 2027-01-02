// An article page's body, shared by its three routes: the loading screen while the list is found and the checks run
// beside the read, then the article. A reader's gone list sends the article to its feed; any other miss is not found.

import { SHORT_ID_PATTERN, type ItemResponse } from '@frontpage/shared';
import type { Route } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AccountOffer } from '@/features/auth/components/account-offer';
import { requireUser } from '@/features/auth/require-user';
import { readGuestItem } from '@/features/guest/guest-server';
import type { ItemScope } from '@/features/items/items-query';
import { readItem } from '@/features/items/items-server';
import { readerArticleHref } from '@/lib/routes';
import { scopeFromPath } from '../_lib/page-scope';
import { READER_FRAME_X } from '../_lib/reader-frame';
import { ReaderLoading } from './reader-loading';
import { ReaderPage } from './reader-page';
import { ReadingSettingsLink } from './reading-settings-link';
import { TourNote } from './tour-note';

interface ReaderRouteProps {
    // The page's own address, to come back to after signing in.
    href: Route;
    // Both already under way: the list the address names (null when the reader has none there), and the article's read in it.
    scope: Promise<ItemScope | null>;
    shortId: string;
    response: Promise<ItemResponse | null>;
}

const TOUR_NOTE = <TourNote page="article" />;

export function ReaderRoute(props: ReaderRouteProps) {
    // A read the API couldn't answer (a 500, a timeout) is the article's failure, not the account's: undefined sends it
    // to the browser to read again, where a second failure shows the reader's own error with Try again.
    const response = props.response.catch(() => undefined);

    return (
        <Suspense fallback={<ReaderLoading shortId={props.shortId} note={TOUR_NOTE} />}>
            <CheckedReader {...props} response={response} />
        </Suspense>
    );
}

// No foot in the Aa popup: the Reading page is a reader's.
export function GuestReaderRoute({ href, scope, shortId }: Omit<ReaderRouteProps, 'response'>) {
    return (
        <Suspense fallback={<ReaderLoading shortId={shortId} />}>
            <GuestReader href={href} scope={scope} shortId={shortId} />
        </Suspense>
    );
}

async function CheckedReader({ href, scope: list, shortId, response }: Omit<ReaderRouteProps, 'response'> & { response: Promise<ItemResponse | null | undefined> }) {
    const reads = Promise.all([list, response]);

    // With an ended session the list is refused too, and may fail first: the sign-in check goes before it.
    reads.catch(() => {});
    await requireUser(href);

    const [scope, read] = await reads;

    // The API finds an article by its id too, but an id isn't its address: not even when the read failed and the
    // browser would read it again.
    if (!SHORT_ID_PATTERN.test(shortId))
        notFound();

    if (!scope)
        await openInFeed(href, shortId, (id) => readItem('all', null, id));

    // The API finds an article by its id too, but an id isn't its address.
    if (!scope || (read && read.item.shortId !== shortId))
        notFound();

    return <ReaderPage scope={scope} shortId={shortId} response={response} settingsLink={<ReadingSettingsLink />} note={TOUR_NOTE} />;
}

// The list the address names is gone (renamed or deleted; a catalogue feed retitled): when the article can still be read
// (`read`, in All Items), it opens in its feed, whose page says why (useMovedNotice). Old slugs aren't kept, so this is
// the one way an old link still leads somewhere. Temporary: the old slug may name a list again later.
async function openInFeed(href: string, shortId: string, read: (shortId: string) => Promise<ItemResponse | null>): Promise<void> {
    const moved = scopeFromPath(href)?.kind;
    const found = moved === 'category' || moved === 'feed' ? await read(shortId) : null;

    if (found?.item.shortId === shortId)
        redirect(`${readerArticleHref({ kind: 'feed', slug: found.item.feed.slug }, shortId)}?moved=${moved}`);
}

async function GuestReader({ href, scope: list, shortId }: Omit<ReaderRouteProps, 'response'>) {
    const scope = await list;

    // An address that names no article is not found; a list that isn't the catalogue's sends a catalogue article to its
    // feed, else is not found. A missing article in one of its lists is the reader's calm "gone" state, as articles leave
    // guest pages after 30 days and old shared links still lead here.
    if (!SHORT_ID_PATTERN.test(shortId))
        notFound();

    if (!scope) {
        await openInFeed(href, shortId, (id) => readGuestItem(ALL_ITEMS, id));
        notFound();
    }

    const response = await readGuestItem(scope, shortId);

    return <ReaderPage scope={scope} shortId={shortId} response={Promise.resolve(response)} afterEnd={<AccountOffer className="mt-2" />} />;
}

const ALL_ITEMS = { kind: 'all' } as const;

// The pages' frame, as the list pages have it. The top is tight so the Back row (40px on lg) sits centred where the
// 52px docked bar puts it: 6px + 20px = 26px down, and Back doesn't move when the bar takes over. While the Text tuner's
// sheet is open, the foot makes room for it, so the article's end can scroll clear of it.
export const READER_FRAME = `${READER_FRAME_X} flex flex-col gap-4 pt-1.5 pb-12 [html[data-tuner=sheet]_&]:pb-[calc(var(--tuner-sheet-h)+2rem)]`;
