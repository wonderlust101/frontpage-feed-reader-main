// One article in the list. Its inputs are plain strings and cached objects, so on the minute tick only the rows whose
// time label changed draw again.

import type { ItemSummary } from '@frontpage/shared';
import { memo } from 'react';
import { ArticleRow } from '@/features/items/components/article-row';
import type { ItemScope } from '@/features/items/items-query';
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

    return (
        <ArticleRow item={item} time={time}>
            <ArticleByline item={item} scope={scope} />
        </ArticleRow>
    );
});
