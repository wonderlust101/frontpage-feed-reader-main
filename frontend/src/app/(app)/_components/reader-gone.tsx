'use client';

// An article link that leads nowhere (the feed dropped it, or it was never the reader's), in the article page's frame.

import type { ItemScope } from '@/features/items/items-query';
import { MissingPage } from './missing-page';
import { NewestIn } from './newest-in';

export function ReaderGone({ scope, shortId }: { scope: ItemScope; shortId: string }) {
    return (
        <MissingPage kind="article" scope={scope} isFramed>
            <NewestIn scope={scope} missing={shortId} />
        </MissingPage>
    );
}
