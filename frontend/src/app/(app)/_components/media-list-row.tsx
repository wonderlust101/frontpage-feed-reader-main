// One article in the list as a Media row: the List row's read dot, menu and byline, with the article's picture in its
// category's colour. Its inputs are plain strings and cached objects, so on the minute tick only changed rows draw again.

import { memo } from 'react';
import { ItemPicture } from '@/features/items/components/item-picture';
import { MediaRow } from '@/features/items/components/media-row';
import { ReadDot } from '@/features/items/components/read-dot';
import { useArticleRowActions } from '../_hooks/use-article-row-actions';
import { useItemFeed } from '../_hooks/use-item-feed';
import type { ItemViewProps } from '../_lib/item-view';
import { ArticleByline } from './article-byline';
import { ArticleMenu } from './article-menu';

// The picture is 150px beside the text on a wide row, and a full-width band on a stacked one. From 1280px the row is wide
// at every text size, so the 320px copy is enough there; below it the band may be stacked, so 640px stays the pick.
const MEDIA_PICTURE_SIZES = '(min-width: 1280px) 150px, 100vw';

// memo: as ArticleListRow's, so the minute tick redraws only the rows whose time label changed.
export const MediaListRow = memo(function MediaListRow({ item, scope, timeLabel, dateTime, fullTime, isNew, priority }: ItemViewProps) {
    const time = { label: timeLabel, dateTime, full: fullTime, isNew };
    const { target, hasOriginal, onOpen, onToggleRead } = useArticleRowActions(item, scope);
    const { title, field } = useItemFeed(item);
    const sticker = { feedId: item.feed.id, title, iconUrl: item.feed.iconUrl };

    return (
        <MediaRow
            item={item}
            time={time}
            target={target}
            hasOriginal={hasOriginal}
            onOpen={onOpen}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={onToggleRead} />}
            // No colour (and Uncategorized) draws the ink-line pattern.
            picture={<ItemPicture src={item.imageUrl} seed={item.id} color={field.id === 'none' ? null : field.color} sticker={sticker} ratio="3/2" priority={priority} sizes={MEDIA_PICTURE_SIZES} />}
        >
            <ArticleByline item={item} scope={scope} />
        </MediaRow>
    );
});
