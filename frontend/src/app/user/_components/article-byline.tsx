'use client';

// A row's byline: the feed's sticker and name (a link to its page), any health trouble (none on its own page), and on All items its category.
// Names, health and colours come from the reader's cached lists, so a rename, retry or move shows in every row at once.

import { UNCATEGORIZED, type FeedHealth, type ItemSummary } from '@frontpage/shared';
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
    const health = HEALTH_MARKS[feed?.health ?? item.feed.health];

    return (
        <>
            {/* The feed's page in Frontpage. The name wraps beside its sticker and is never cut off; the arrow keeps to its last word.
                On touch a 44px hit area, so a near-miss opens neither this nor the row. */}
            <Link href={readerFeedHref(item.feed.id)} className="group/feed pointer-events-auto relative flex min-w-0 max-w-full items-start gap-2 rounded-tag pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-[calc(1.375rem-0.5lh)]">
                <FeedSticker feedId={item.feed.id} title={title} size="byline" iconUrl={item.feed.iconUrl} />
                <span className="min-w-0 break-words text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] group-hover/feed:decoration-ink">{title}</span>
                <Icon name="forward" size="inline" className="mt-[calc(0.5lh-0.5rem)]" />
            </Link>
            {health && <HealthMark health={health} label={feed && feedStatus(feed)?.pill} />}
            {/* 24px or more to click, 36px to tap: the feed line above and the excerpt below sit within reach. Drawn outside the
                link, so the hit area adds no height and the text lines up with the name's. The dot sits outside the text flow,
                so a long single word can't leave it alone on a line. */}
            {scope.kind === 'all' && categoryName && (
                <Link
                    href={readerCategoryHref(categoryId ?? UNCATEGORIZED)}
                    className="pointer-events-auto relative block max-w-full rounded-tag indent-4 text-ink-2 before:absolute before:inset-x-0 before:-inset-y-[max(0px,calc(0.75rem-0.5lh))] hover:text-ink hover:underline pointer-coarse:before:-inset-y-[calc(1.125rem-0.5lh)]"
                >
                    <span aria-hidden="true" className="field-dot fill-edge absolute start-0 top-[calc(0.5lh-0.3125rem)] size-2.5 rounded-full" style={{ background: fieldOrNone(category?.color).color }} />
                    <span className="break-words [overflow-wrap:anywhere]">{categoryName}</span>
                </Link>
            )}
        </>
    );
}
