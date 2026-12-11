// One article in the list as a card: the List row's read dot, menu and title, its picture in its category's colour (the
// pattern band for an article with no picture, and for every article on a text feed's own page) and its feed line. Plain inputs, so on the minute tick only changed cards draw again.

import Link from 'next/link';
import { memo } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { ArticleCard } from '@/features/items/components/article-card';
import { ItemPicture } from '@/features/items/components/item-picture';
import { ReadDot } from '@/features/items/components/read-dot';
import { readerFeedHref } from '@/lib/routes';
import { useArticleRowActions } from '../_hooks/use-article-row-actions';
import { useItemFeed } from '../_hooks/use-item-feed';
import type { ItemViewProps } from '../_lib/item-view';
import { FeedHealthMark, LINK, NAME } from './article-byline';
import { ArticleMenu } from './article-menu';

// memo: as ArticleListRow's, so the minute tick redraws only the cards whose time label changed.
export const CardListItem = memo(function CardListItem({ item, scope, timeLabel, dateTime, fullTime, variant, priority }: ItemViewProps) {
    const time = { label: timeLabel, dateTime, full: fullTime };
    const { readerHref, hasOriginal, onOpen, onToggleRead } = useArticleRowActions(item, scope);
    const { feed, title, categoryId, category, field } = useItemFeed(item);
    const isBand = variant === 'band' || item.imageUrl === null;
    const sticker = { feedId: item.feed.id, title, iconUrl: item.feed.iconUrl };

    return (
        <ArticleCard
            item={item}
            time={time}
            readerHref={readerHref}
            hasOriginal={hasOriginal}
            onOpen={onOpen}
            variant={isBand ? 'band' : 'picture'}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={onToggleRead} feedHref={scope.kind === 'feed' ? undefined : readerFeedHref(item.feed.id)} />}
            // All items names each card's category under its feed (F28), by more than its picture's tint.
            category={
                scope.kind === 'all' && (
                    <span className="flex min-w-0 items-center gap-2 text-muted">
                        <span className="field-dot fill-edge size-2.5 shrink-0 rounded-full" style={{ background: field.color }} aria-hidden="true" />
                        <span className="truncate">{categoryId === null ? UNCATEGORIZED_NAME : category?.name}</span>
                    </span>
                )
            }
            // A band is the pattern, whatever the article holds (E1); an article with no picture gets one on any page. No colour (and Uncategorized) draws the ink-line pattern.
            picture={<ItemPicture src={isBand ? null : item.imageUrl} seed={item.id} color={field.id === 'none' ? null : field.color} sticker={sticker} ratio={isBand ? '9/2' : '3/2'} priority={priority} stickerSize="card" />}
        >
            {/* The byline's link, out of the Tab order (G15: the card's stops are its title and ⋯, which holds Go to feed). */}
            {scope.kind !== 'feed' && (
                <>
                    <Link href={readerFeedHref(item.feed.id)} tabIndex={-1} className={`group/feed ${LINK} z-10`}>
                        <FeedSticker feedId={item.feed.id} title={title} size="byline" iconUrl={item.feed.iconUrl} />
                        <span className={NAME}>{title}</span>
                    </Link>
                    <FeedHealthMark item={item} feed={feed} />
                </>
            )}
        </ArticleCard>
    );
});
