// An article page's body, shared by its three routes: the title-first loading screen while the visitor's checks run
// beside the article's read, then the article. A list that isn't theirs is not found (notFound needs a server).

import type { ItemResponse } from '@frontpage/shared';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AccountOffer } from '@/features/auth/components/account-offer';
import { requireUser } from '@/features/auth/require-user';
import { isGuestList, readGuestItem } from '@/features/guest/guest-server';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref } from '@/lib/routes';
import { READER_FRAME_X } from '../_lib/reader-frame';
import { ReaderLoading } from './reader-loading';
import { ReaderPage } from './reader-page';
import { ReadingSettingsLink } from './reading-settings-link';

interface ReaderRouteProps {
    scope: ItemScope;
    itemId: string;
    // Both already under way: the article's read, and whether the list is the reader's.
    response: Promise<ItemResponse | null>;
    isTheirs: Promise<boolean>;
}

export function ReaderRoute(props: ReaderRouteProps) {
    // A read the API couldn't answer (a 500, a timeout) is the article's failure, not the account's: undefined sends it
    // to the browser to read again, where a second failure shows the reader's own error with Try again.
    const response = props.response.catch(() => undefined);

    return (
        <Suspense fallback={<ReaderLoading scope={props.scope} itemId={props.itemId} />}>
            <CheckedReader {...props} response={response} />
        </Suspense>
    );
}

// No foot in the Aa popup: the Reading page is a reader's.
export function GuestReaderRoute({ scope, itemId }: Pick<ReaderRouteProps, 'scope' | 'itemId'>) {
    return (
        <Suspense fallback={<ReaderLoading scope={scope} itemId={itemId} />}>
            <GuestReader scope={scope} itemId={itemId} />
        </Suspense>
    );
}

async function CheckedReader({ scope, itemId, response, isTheirs }: Omit<ReaderRouteProps, 'response'> & { response: Promise<ItemResponse | null | undefined> }) {
    const [, theirs] = await Promise.all([requireUser(readerArticleHref(scope, itemId)), isTheirs]);

    if (!theirs)
        notFound();

    return <ReaderPage scope={scope} itemId={itemId} response={response} settingsLink={<ReadingSettingsLink />} />;
}

async function GuestReader({ scope, itemId }: Pick<ReaderRouteProps, 'scope' | 'itemId'>) {
    const response = await readGuestItem(scope, itemId);

    // A list that isn't the catalogue's is not found; a missing article in one of its lists is the reader's calm "gone"
    // state, as articles leave guest pages after 30 days and old shared links still lead here.
    if (!response && !(await isGuestList(scope)))
        notFound();

    return <ReaderPage scope={scope} itemId={itemId} response={Promise.resolve(response)} afterEnd={<AccountOffer className="mt-2" />} />;
}

// The pages' frame, as the list pages have it. The top is tight so the Back row (40px on lg) sits centred where the
// 52px docked bar puts it: 6px + 20px = 26px down, and Back doesn't move when the bar takes over. While the Text tuner's
// sheet is open, the foot makes room for it, so the article's end can scroll clear of it.
export const READER_FRAME = `${READER_FRAME_X} flex flex-col gap-4 pt-1.5 pb-12 [html[data-tuner=sheet]_&]:pb-[calc(var(--tuner-sheet-h)+2rem)]`;
