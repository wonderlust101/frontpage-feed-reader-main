// One article in the list as a Media row: the List row's read dot, menu and byline, with the article's picture in its
// category's colour. Its inputs are plain strings and cached objects, so on the minute tick only changed rows draw again.

import type { ItemSummary } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { memo } from 'react';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone } from '@/features/categories/fields';
import { ItemPicture } from '@/features/items/components/item-picture';
import { MediaRow } from '@/features/items/components/media-row';
import { ReadDot } from '@/features/items/components/read-dot';
import type { ItemScope } from '@/features/items/items-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { useArticleRowActions } from '../_hooks/use-article-row-actions';
import { ArticleByline } from './article-byline';
import { ArticleMenu } from './article-menu';

interface MediaListRowProps {
    item: ItemSummary;
    scope: ItemScope;
    timeLabel: string;
    dateTime: string;
    fullTime: string;
    // Cards only: a Media row ignores it.
    variant: 'picture' | 'band';
    // The first visible picture: fetched at once, ahead of the rest.
    priority: boolean;
}

// memo: as ArticleListRow's, so the minute tick redraws only the rows whose time label changed.
export const MediaListRow = memo(function MediaListRow({ item, scope, timeLabel, dateTime, fullTime, priority }: MediaListRowProps) {
    const time = { label: timeLabel, dateTime, full: fullTime };
    const { readerHref, hasOriginal, onOpen, onToggleRead } = useArticleRowActions(item, scope);
    // Selected, so a change elsewhere in the lists (an unread count) doesn't draw the row again. A feed's live name and category.
    const { data: feed } = useQuery({ ...subscriptionsQuery, select: (list) => list.subscriptions.find((entry) => entry.feedId === item.feed.id) });
    const categoryId = feed ? feed.categoryId : item.feed.categoryId;
    const { data: colorId } = useQuery({ ...categoriesQuery, select: (list) => list.categories.find((entry) => entry.id === categoryId)?.color ?? null });
    const field = fieldOrNone(colorId);
    const sticker = { feedId: item.feed.id, title: feed?.title ?? item.feed.title, iconUrl: item.feed.iconUrl };

    return (
        <MediaRow
            item={item}
            time={time}
            readerHref={readerHref}
            hasOriginal={hasOriginal}
            onOpen={onOpen}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={onToggleRead} />}
            // No colour (and Uncategorized) draws the ink-line pattern.
            picture={<ItemPicture src={item.imageUrl} seed={item.id} color={field.id === 'none' ? null : field.color} sticker={sticker} ratio="3/2" priority={priority} />}
        >
            <ArticleByline item={item} scope={scope} />
        </MediaRow>
    );
});
