// One article in the list: its read dot (a mark) and its menu (read or unread, open or copy the original). Its inputs are
// plain strings and cached objects, so on the minute tick only the rows whose time label changed draw again.

import { memo } from 'react';
import { ArticleRow } from '@/features/items/components/article-row';
import { ReadDot } from '@/features/items/components/read-dot';
import { useArticleRowActions } from '../_hooks/use-article-row-actions';
import type { ItemViewProps } from '../_lib/item-view';
import { ArticleByline } from './article-byline';
import { ArticleMenu } from './article-menu';

// memo: a measured redraw: the minute tick at 356 rows took 15 ms of script on the dev server without it, 11 with; AGENTS.md allows it for measured slowdowns.
export const ArticleListRow = memo(function ArticleListRow({ item, scope, timeLabel, dateTime, fullTime, isNew }: ItemViewProps) {
    const time = { label: timeLabel, dateTime, full: fullTime, isNew };
    const { target, hasOriginal, onOpen, onToggleRead } = useArticleRowActions(item, scope);

    return (
        <ArticleRow
            item={item}
            time={time}
            target={target}
            hasOriginal={hasOriginal}
            onOpen={onOpen}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={onToggleRead} />}
        >
            <ArticleByline item={item} scope={scope} />
        </ArticleRow>
    );
});
