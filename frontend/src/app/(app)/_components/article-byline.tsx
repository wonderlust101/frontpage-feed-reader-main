'use client';

// A row's byline, one line: the feed's sticker and name (a link to its page), any health trouble, and on All Items its category (none on a feed's own page).
// Names, health and colours come from the reader's cached lists, so a rename, retry or move shows in every row at once.

import type { FeedHealth, ItemSummary, Subscription } from '@frontpage/shared';
import Link from 'next/link';
import { feedStatus } from '@/app/(app)/_lib/feed-status';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { HealthMark, type HealthMarkState } from '@/components/ui/health-mark';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import { readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { useItemFeed } from '../_hooks/use-item-feed';

// The article's own copy knows only this much, not why. A working feed has no mark.
const HEALTH_MARKS: Record<FeedHealth, HealthMarkState | null> = { active: null, stale: 'stale', error: 'failing', dead: 'dead' };

// Both links are "● Name", underlined (no arrow: the underline says link); names wrap in full beside their dot. The pseudo-element
// grows the hit area to 24px (44px on touch) without adding height, and the link sits above the row's stretched title link.
// Shared with a card's feed line.
export const LINK = 'pointer-events-auto relative flex min-w-0 max-w-full items-start gap-2 rounded-tag before:absolute before:inset-x-0 before:-inset-y-[max(0px,calc(12px-0.5lh))] pointer-coarse:before:-inset-y-[max(0px,calc(22px-0.5lh))]';
export const NAME = 'min-w-0 break-words [overflow-wrap:anywhere] text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] group-hover/feed:decoration-ink group-hover/category:decoration-ink';
// A feed's name stops at about 28 characters with an ellipsis (its title tooltip has it whole), so a long publisher
// name ("Articles on Smashing Magazine — For Web Designers…") doesn't fill every row; categories keep their whole name.
export const FEED_NAME = `${NAME} max-w-[28ch] truncate pb-[0.2em]`;

// A feed in trouble says so (none for a working one): from the reader's live list, else the article's copy.
export function FeedHealthMark({ item, feed }: { item: ItemSummary; feed: Subscription | undefined }) {
    const status = feed && feedStatus(feed);
    const health = feed ? status?.mark : HEALTH_MARKS[item.feed.health];

    return health && <HealthMark health={health} label={status?.pill} />;
}

export function ArticleByline({ item, scope }: { item: ItemSummary; scope: ItemScope }) {
    const { feed, title, feedSlug, categoryId, categorySlug, category, field } = useItemFeed(item);

    if (scope.kind === 'feed')
        return null;

    const categoryName = categoryId === null ? UNCATEGORIZED_NAME : category?.name;

    return (
        <>
            <Link href={readerFeedHref(feedSlug)} title={title} className={`group/feed ${LINK}`}>
                <FeedSticker feedId={item.feed.id} title={title} size="byline" iconUrl={item.feed.iconUrl} seed={item.id} />
                <span className={FEED_NAME}>{title}</span>
            </Link>
            <FeedHealthMark item={item} feed={feed} />
            {scope.kind === 'all' && categoryName && categorySlug && (
                <Link href={readerCategoryHref(categorySlug)} className={`group/category ${LINK}`}>
                    <span aria-hidden="true" className="field-dot fill-edge mt-[calc(0.5lh-0.3125rem)] size-2.5 shrink-0 rounded-full" style={{ background: field.color }} />
                    <span className={NAME}>{categoryName}</span>
                </Link>
            )}
        </>
    );
}
