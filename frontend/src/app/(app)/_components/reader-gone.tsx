'use client';

// An article link that leads nowhere (the feed dropped it, or it was never the reader's): Back, then the Missing state with
// why, the way to its list, and that list's two newest articles.

import type { ItemScope } from '@/features/items/items-query';
import { readerListHref } from '@/lib/routes';
import { useReaderList } from '../_hooks/use-reader-list';
import { useLibrarySource } from '../_lib/library-source';
import { MissingStage, NewestIn } from './missing-stage';
import { ReaderBackRow } from './reader-back-row';

export function ReaderGone({ scope, shortId }: { scope: ItemScope; shortId: string }) {
    const source = useLibrarySource();
    const list = useReaderList(scope);
    const why = source.isGuest
        ? 'Guest pages go back 30 days, so it may have aged out, or its feed dropped it.'
        : 'Its feed may have dropped it, or you unsubscribed from the feed. Everything else is where you left it.';

    return (
        <div className="flex flex-col gap-6">
            <ReaderBackRow scope={scope} shortId={shortId} />
            <MissingStage
                title="This article isn’t here"
                why={why}
                link={{ href: readerListHref(scope), label: `Go to ${list.name}` }}
            >
                <NewestIn scope={scope} missing={shortId} />
            </MissingStage>
        </div>
    );
}
