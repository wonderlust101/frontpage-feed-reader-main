// One article in the list. Its inputs are plain strings and cached objects, so on the minute tick only the rows whose
// time label changed draw again.

import type { ItemSummary } from '@frontpage/shared';
import { memo } from 'react';
import { ArticleRow } from '@/features/items/components/article-row';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { ArticleByline } from './article-byline';

interface ArticleListRowProps {
    item: ItemSummary;
    scope: ItemScope;
    timeLabel: string;
    dateTime: string;
    fullTime: string;
}

// memo: a measured redraw: the minute tick at 356 rows took 15 ms of script on the dev server without it, 11 with; AGENTS.md allows it for measured slowdowns.
export const ArticleListRow = memo(function ArticleListRow({ item, scope, timeLabel, dateTime, fullTime }: ArticleListRowProps) {
    const time = { label: timeLabel, dateTime, full: fullTime };
    const readerNav = useReaderNavStore();
    // Old rows may hold a javascript: or data: address from before ingest checked it.
    const originalHref = isWebUrl(item.url) ? item.url : null;

    return (
        <ArticleRow
            item={item}
            time={time}
            readerHref={readerArticleHref(scope, item.id)}
            originalHref={originalHref}
            // The reader's Back goes back in history to this list (D7); a click that opens another tab leaves this one here.
            onOpen={(event) => isPlainClick(event) && readerNav.getState().setOpenedFrom({ href: readerListHref(scope), itemId: item.id })}
        >
            <ArticleByline item={item} scope={scope} />
        </ArticleRow>
    );
});
