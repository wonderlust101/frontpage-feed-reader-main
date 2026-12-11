// One article in the list as a card: the List row's read dot, menu and title, its picture in its category's colour (the
// pattern band on a text feed's own page) and its feed line. Plain inputs, so on the minute tick only changed cards draw again.

import type { ItemSummary } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { memo } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { ArticleCard } from '@/features/items/components/article-card';
import { ItemPicture } from '@/features/items/components/item-picture';
import { ReadDot } from '@/features/items/components/read-dot';
import type { ItemScope } from '@/features/items/items-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { readerFeedHref } from '@/lib/routes';
import { useArticleRowActions } from '../_hooks/use-article-row-actions';
import { ArticleMenu } from './article-menu';

interface CardListItemProps {
    item: ItemSummary;
    scope: ItemScope;
    timeLabel: string;
    dateTime: string;
    fullTime: string;
    // 'band' on a text feed's own page (its flag, read once).
    variant: 'picture' | 'band';
    // The first visible picture: fetched at once, ahead of the rest.
    priority: boolean;
}

// Out of the Tab order (G15: the card's stops are its title and ⋯, which holds Go to feed); as tall as its sticker.
const FEED_LINK = 'relative z-10 flex min-w-0 items-start gap-2 rounded-tag';
const FEED_NAME = 'min-w-0 [overflow-wrap:anywhere] text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] group-hover/feed:decoration-ink';

// memo: as ArticleListRow's, so the minute tick redraws only the cards whose time label changed.
export const CardListItem = memo(function CardListItem({ item, scope, timeLabel, dateTime, fullTime, variant, priority }: CardListItemProps) {
    const time = { label: timeLabel, dateTime, full: fullTime };
    const { readerHref, onOpen, onToggleRead } = useArticleRowActions(item, scope);
    // Selected, so a change elsewhere in the lists (an unread count) doesn't draw the card again. A feed's live name and category.
    const { data: feed } = useQuery({ ...subscriptionsQuery, select: (list) => list.subscriptions.find((entry) => entry.feedId === item.feed.id) });
    const categoryId = feed ? feed.categoryId : item.feed.categoryId;
    // Its name and colour only, kept equal across reads, so a change to its unread count doesn't draw the card again.
    const { data: category } = useQuery({
        ...categoriesQuery,
        select: (list) => {
            const found = list.categories.find((entry) => entry.id === categoryId);

            return found && { name: found.name, color: found.color };
        },
    });
    const field = fieldOrNone(category?.color);
    const title = feed?.title ?? item.feed.title;
    const isBand = variant === 'band';
    const sticker = { feedId: item.feed.id, title, iconUrl: item.feed.iconUrl };

    return (
        <ArticleCard
            item={item}
            time={time}
            readerHref={readerHref}
            onOpen={onOpen}
            variant={variant}
            status={<ReadDot isRead={item.isRead} />}
            actions={<ArticleMenu item={item} onToggleRead={onToggleRead} feedHref={scope.kind === 'feed' ? undefined : readerFeedHref(item.feed.id)} />}
            // A band is the pattern, whatever the article holds (E1). No colour (and Uncategorized) draws the ink-line pattern.
            picture={<ItemPicture src={isBand ? null : item.imageUrl} seed={item.id} color={field.id === 'none' ? null : field.color} sticker={sticker} ratio={isBand ? '9/2' : '3/2'} priority={priority} stickerSize="card" />}
        >
            {scope.kind !== 'feed' && (
                <Link href={readerFeedHref(item.feed.id)} tabIndex={-1} className={`group/feed ${FEED_LINK}`}>
                    <FeedSticker feedId={item.feed.id} title={title} size="byline" iconUrl={item.feed.iconUrl} />
                    <span className={FEED_NAME}>{title}</span>
                </Link>
            )}
            {/* All items says each card's category by more than its picture's tint (F28): a dot, named for screen readers. */}
            {scope.kind === 'all' && (
                <span className="field-dot fill-edge mt-[calc(0.5lh-0.3125rem)] size-2.5 shrink-0 rounded-full" style={{ background: field.color }}>
                    <span className="sr-only">{categoryId === null ? UNCATEGORIZED_NAME : category?.name}</span>
                </span>
            )}
        </ArticleCard>
    );
});
