'use client';

// The add-feed dialog's card, with what came in: the count from the counts the app reloads after an add, and the newest
// date from the feed's first page, which this also loads ahead, so Start reading opens at once.

import type { SubscriptionDetail } from '@frontpage/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Ref } from 'react';
import { formatDate, readerDayOptions } from '@/features/items/day-groups';
import { itemCountsQuery, itemsQuery } from '@/features/items/items-query';
import { AddedCard } from '@/features/subscriptions/components/added-card';
import { hostOf } from '@/features/subscriptions/components/subscribe-problem';

interface AddedFeedCardProps {
    titleId: string;
    startRef: Ref<HTMLButtonElement>;
    subscription: SubscriptionDetail;
    foundOn: string | null;
    // As typed: "found on" only names a page on another site.
    address: string;
    category: { name: string; color: string };
    undoProblem: string | null;
    replaces: string | null;
    onStartReading: () => void;
    onAddAnother: () => void;
    onUndo: () => void;
    onDone: () => void;
}

export function AddedFeedCard({ subscription, foundOn, address, ...card }: AddedFeedCardProps) {
    const { data: count } = useQuery({ ...itemCountsQuery, select: (counts) => counts.feeds.find((feed) => feed.feedId === subscription.feedId)?.items });
    const { data: newest } = useInfiniteQuery({
        ...itemsQuery({ kind: 'feed', id: subscription.feedId }, null),
        select: (data) => data.pages[0]?.items[0]?.sortAt ?? null,
    });
    const foundOnHost = foundOn && new URL(foundOn).hostname.replace(/^www\./, '');
    const foundElsewhere = foundOnHost && foundOnHost !== hostOf(address) ? foundOnHost : null;
    // The server's rule, as the list behind shows it: no new article for 30 days.
    const isStale = subscription.health === 'stale';
    const articles = count === undefined || newest === undefined ? null : count === 0 ? 'No articles yet' : `${count.toLocaleString()} ${count === 1 ? 'article' : 'articles'}`;
    const now = new Date();
    const details = articles && [articles, newest && !isStale && `latest ${formatDate(newest, 'day', now, readerDayOptions())}`, foundElsewhere && `found on ${foundElsewhere}`].filter(Boolean).join(' · ');

    return (
        <AddedCard
            {...card}
            feedId={subscription.feedId}
            title={subscription.title}
            description={subscription.description}
            details={details}
            health={isStale ? 'stale' : null}
            healthLabel={isStale && newest ? `Quiet since ${quietSince(newest, now)}` : undefined}
        />
    );
}

// "June", or "June 2025" in another year, for the card's mark: "Quiet since June".
function quietSince(newest: string, now: Date): string {
    const options = readerDayOptions();
    const date = new Date(newest);
    const year = date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' as const };

    return new Intl.DateTimeFormat(options.locale, { timeZone: options.timeZone, month: 'long', ...year }).format(date);
}
