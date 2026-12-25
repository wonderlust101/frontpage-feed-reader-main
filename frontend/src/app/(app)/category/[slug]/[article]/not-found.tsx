// An article address that leads nowhere: the reader's calm Missing state (DESIGN.md, Reader view), for All Items. It never
// names the feed: that would tell anyone guessing a short id which feed the article is in.

import type { ItemScope } from '@/features/items/items-query';
import { ReaderGone } from '../../../_components/reader-gone';
import { READER_FRAME } from '../../../_components/reader-route';

const ALL_ITEMS: ItemScope = { kind: 'all' };

export default function ArticleNotFound() {
    // A not-found page never learns the address's short id; no article in the list has it anyway.
    return (
        <div className={READER_FRAME}>
            <ReaderGone scope={ALL_ITEMS} shortId="" />
        </div>
    );
}
