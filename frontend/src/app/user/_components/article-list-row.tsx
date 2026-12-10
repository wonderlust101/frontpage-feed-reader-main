// One article in the list: its read dot (a mark) and its menu (read or unread, open or copy the original). Its inputs are
// plain strings and cached objects, so on the minute tick only the rows whose time label changed draw again.

import type { ItemSummary } from '@frontpage/shared';
import { memo } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { ArticleRow } from '@/features/items/components/article-row';
import { ReadDot } from '@/features/items/components/read-dot';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { useReadActions } from '../_lib/shared-library';
import { ArticleByline } from './article-byline';
import { ArticleMenu } from './article-menu';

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
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();

    // Focus goes back to "⋯", whose name doesn't change, so a screen reader hears the result instead.
    async function toggleRead() {
        const isRead = !item.isRead;

        if (await setRead([item], isRead))
            toasts.announce(`Marked as ${isRead ? 'read' : 'unread'}: ${item.title}`);
    }

    return (
        <ArticleRow
            item={item}
            time={time}
            readerHref={readerArticleHref(scope, item.id)}
            hasOriginal={isWebUrl(item.url)}
            // The reader's Back goes back in history to this list (D7); a click that opens another tab leaves this one here.
            onOpen={(event) => isPlainClick(event) && readerNav.getState().setOpenedFrom({ href: readerListHref(scope), itemId: item.id })}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={() => void toggleRead()} />}
        >
            <ArticleByline item={item} scope={scope} />
        </ArticleRow>
    );
});
