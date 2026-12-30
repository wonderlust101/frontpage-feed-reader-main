// An article address that leads nowhere, for every list's article route: the Missing page, for All Items. It never
// names the feed: that would tell anyone guessing a short id which feed the article is in.

import type { ItemScope } from '@/features/items/items-query';
import { ReaderGone } from './reader-gone';
import { READER_FRAME } from './reader-route';

const ALL_ITEMS: ItemScope = { kind: 'all' };

export function ArticleNotFound() {
    // A not-found page never learns the address's short id; no article in the list has it anyway.
    return (
        <div className={READER_FRAME}>
            <ReaderGone scope={ALL_ITEMS} shortId="" />
        </div>
    );
}
