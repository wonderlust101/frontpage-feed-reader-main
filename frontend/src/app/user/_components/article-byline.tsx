'use client';

// A row's byline, one line: the feed's sticker and name (a link to its page), any health trouble, and on All items its category (none on a feed's own page).
// Names, health and colours come from the reader's cached lists, so a rename, retry or move shows in every row at once.

import { UNCATEGORIZED, type FeedHealth, type ItemSummary, type Subscription } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { feedStatus } from '@/app/user/_lib/feed-status';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { HealthMark, type HealthMarkState } from '@/components/ui/health-mark';
import { Icon } from '@/components/ui/icon';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { readerCategoryHref, readerFeedHref } from '@/lib/routes';

// A working feed has no mark.
const HEALTH_MARKS: Record<FeedHealth, HealthMarkState | null> = { active: null, stale: 'stale', error: 'failing', dead: 'dead' };

// Both links are "● Name →", underlined; names wrap in full beside their dot and the arrow ends the last line. The pseudo-element
// grows the hit area to 24px (44px on touch) without adding height, and the link sits above the row's stretched title link.
// Shared with a card's feed line.
export const LINK = 'pointer-events-auto relative flex min-w-0 max-w-full items-start gap-2 rounded-tag before:absolute before:inset-x-0 before:-inset-y-[max(0px,calc(12px-0.5lh))] pointer-coarse:before:-inset-y-[max(0px,calc(22px-0.5lh))]';
export const NAME = 'min-w-0 break-words [overflow-wrap:anywhere] text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] group-hover/feed:decoration-ink group-hover/category:decoration-ink';
// Centred on its line, as the dot is.
const ARROW = 'ml-2 inline align-top mt-[calc(0.5lh-0.5rem)]';

// The arrow rides on the name's last letter, so it can't wrap away from the last word, and the name still breaks anywhere.
function NameAndArrow({ name }: { name: string }) {
    const last = [...new Intl.Segmenter().segment(name)].at(-1)?.segment ?? '';

    return (
        <span className={NAME}>
            {name.slice(0, name.length - last.length)}
            <span className="whitespace-nowrap">
                {last}
                <Icon name="forward" size="inline" className={ARROW} />
            </span>
        </span>
    );
}

// A feed in trouble says so (none for a working one): from the reader's live list, else the article's copy.
export function FeedHealthMark({ item, feed }: { item: ItemSummary; feed: Subscription | undefined }) {
    const health = HEALTH_MARKS[feed?.health ?? item.feed.health];

    return health && <HealthMark health={health} label={feed && feedStatus(feed)?.pill} />;
}

export function ArticleByline({ item, scope }: { item: ItemSummary; scope: ItemScope }) {
    const { data: subscriptions } = useQuery(subscriptionsQuery);
    const { data: categories } = useQuery(categoriesQuery);

    if (scope.kind === 'feed')
        return null;

    const feed = subscriptions?.subscriptions.find((entry) => entry.feedId === item.feed.id);
    const title = feed?.title ?? item.feed.title;
    const categoryId = feed ? feed.categoryId : item.feed.categoryId;
    const category = categoryId === null ? undefined : categories?.categories.find((entry) => entry.id === categoryId);
    const categoryName = categoryId === null ? UNCATEGORIZED_NAME : category?.name;

    return (
        <>
            <Link href={readerFeedHref(item.feed.id)} className={`group/feed ${LINK}`}>
                <FeedSticker feedId={item.feed.id} title={title} size="byline" iconUrl={item.feed.iconUrl} />
                <NameAndArrow name={title} />
            </Link>
            <FeedHealthMark item={item} feed={feed} />
            {scope.kind === 'all' && categoryName && (
                <Link href={readerCategoryHref(categoryId ?? UNCATEGORIZED)} className={`group/category ${LINK}`}>
                    <span aria-hidden="true" className="field-dot fill-edge mt-[calc(0.5lh-0.3125rem)] size-2.5 shrink-0 rounded-full" style={{ background: fieldOrNone(category?.color).color }} />
                    <NameAndArrow name={categoryName} />
                </Link>
            )}
        </>
    );
}
