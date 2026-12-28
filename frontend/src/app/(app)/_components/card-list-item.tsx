// One article as a card: the List row's read dot, menu and title, its picture in its category's colour (its pattern
// when it has none; a band on a text feed's page) and its feed line. Plain inputs, so the minute tick draws only changed cards.

import Link from 'next/link';
import { memo } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { ArticleCard } from '@/features/items/components/article-card';
import { FEED_NAME, LINK, NAME } from '@/features/items/components/byline';
import { ItemPicture } from '@/features/items/components/item-picture';
import { ReadDot } from '@/features/items/components/read-dot';
import { readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { useArticleRowActions } from '../_hooks/use-article-row-actions';
import { useItemFeed } from '../_hooks/use-item-feed';
import type { ItemViewProps } from '../_lib/item-view';
import { FeedHealthMark } from './article-byline';
import { ArticleMenu } from './article-menu';

// From 1280px the grid's cards are about 20rem wide, so the 320px copy serves a standard screen; narrower, a card can run
// the column's width, so 640px stays the pick.
const CARD_PICTURE_SIZES = '(min-width: 1280px) 20rem, 100vw';

// The feed and category links' hit areas each take half the card's 0.5rem gap between them (more where they already reach
// further), so a click between the two lines lands on one of them rather than opening the article.
const MEETS_BELOW = 'before:-bottom-[max(0.25rem,calc(12px-0.5lh))]';
const MEETS_ABOVE = 'before:-top-[max(0.25rem,calc(12px-0.5lh))]';

// memo: as ArticleListRow's, so the minute tick redraws only the cards whose time label changed.
export const CardListItem = memo(function CardListItem({ item, scope, timeLabel, dateTime, fullTime, isNew, variant, priority }: ItemViewProps) {
    const time = { label: timeLabel, dateTime, full: fullTime, isNew };
    const { target, hasOriginal, onOpen, onToggleRead } = useArticleRowActions(item, scope);
    const { feed, title, feedSlug, categoryId, categorySlug, category, field } = useItemFeed(item);
    const isBand = variant === 'band';
    const sticker = { feedId: item.feed.id, title, iconUrl: item.feed.iconUrl };
    const categoryHref = scope.kind === 'all' && categorySlug ? readerCategoryHref(categorySlug) : undefined;

    return (
        <ArticleCard
            item={item}
            time={time}
            target={target}
            hasOriginal={hasOriginal}
            onOpen={onOpen}
            variant={isBand ? 'band' : 'picture'}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={onToggleRead} feedHref={scope.kind === 'feed' ? undefined : readerFeedHref(feedSlug)} categoryHref={categoryHref} />}
            // All Items names each card's category under its feed (F28), by more than its picture's tint, as a link like the
            // feed's (out of the Tab order too; its ⋯ holds Go to category). Its dot is centred in the feed icon's width (1.5em),
            // so the two names start together, and its hit area reaches up to meet the feed link's: the gap opens neither.
            category={
                categoryHref && (
                    <Link href={categoryHref} tabIndex={-1} className={`group/category ${LINK} ${MEETS_ABOVE} z-10 self-start`}>
                        <span className="field-dot fill-edge mx-[calc(0.75em-0.3125rem)] mt-[calc(0.5lh-0.3125rem)] size-2.5 shrink-0 rounded-full" style={{ background: field.color }} aria-hidden="true" />
                        <span className={NAME}>{categoryId === null ? UNCATEGORIZED_NAME : category?.name}</span>
                    </Link>
                )
            }
            // A band is the pattern, whatever the article holds (E1), on a text feed's page only; elsewhere an article with no
            // picture keeps the 3:2 box, filled with its pattern, so a row's titles line up. No colour draws the ink-line pattern.
            picture={<ItemPicture src={isBand ? null : item.imageUrl} seed={item.id} color={field.id === 'none' ? null : field.color} sticker={sticker} ratio={isBand ? '9/2' : '3/2'} priority={priority} stickerSize="card" sizes={CARD_PICTURE_SIZES} />}
        >
            {/* The byline's link, out of the Tab order (G15: the card's stops are its title and ⋯, which holds Go to feed). */}
            {scope.kind !== 'feed' && (
                <>
                    <Link href={readerFeedHref(feedSlug)} tabIndex={-1} title={title} className={`group/feed ${LINK} ${MEETS_BELOW} z-10`}>
                        <FeedSticker feedId={item.feed.id} title={title} size="byline" iconUrl={item.feed.iconUrl} seed={item.id} />
                        <span className={FEED_NAME}>{title}</span>
                    </Link>
                    <FeedHealthMark item={item} feed={feed} />
                </>
            )}
        </ArticleCard>
    );
});
