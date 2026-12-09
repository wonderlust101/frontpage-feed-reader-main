// An article page's body, shared by its three routes: the title-first loading screen while the sign-in and list checks
// run beside the article's read, then the article. A list that isn't the reader's is not found (notFound needs a server).

import type { ItemResponse } from '@frontpage/shared';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref } from '@/lib/routes';
import { ReaderLoading } from './reader-loading';
import { ReaderPage } from './reader-page';

interface ReaderRouteProps {
    scope: ItemScope;
    itemId: string;
    // Both already under way: the article's read, and whether the list is the reader's.
    response: Promise<ItemResponse | null>;
    isTheirs: Promise<boolean>;
}

export function ReaderRoute(props: ReaderRouteProps) {
    return (
        <Suspense fallback={<ReaderLoading scope={props.scope} itemId={props.itemId} />}>
            <CheckedReader {...props} />
        </Suspense>
    );
}

async function CheckedReader({ scope, itemId, response, isTheirs }: ReaderRouteProps) {
    const [, theirs] = await Promise.all([requireUser(readerArticleHref(scope, itemId)), isTheirs]);

    if (!theirs)
        notFound();

    return <ReaderPage scope={scope} itemId={itemId} response={response} />;
}

// The pages' frame, as the list pages have it.
export const READER_FRAME = 'mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12';
