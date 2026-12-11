'use client';

// The top of a list page: the trail, an identity tile and the live title, the unread and article counts, then the page
// rule in the page's colour.

import { UNCATEGORIZED } from '@frontpage/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { ReactNode, Ref } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { AllItemsTile, CategoryTile } from '@/components/ui/identity-tile';
import { PageRule } from '@/components/ui/page-rule';
import { TextLink } from '@/components/ui/text-link';
import { Trail } from '@/components/ui/trail';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { countsLine, totalFor, unreadFor } from '@/features/items/item-counts';
import { itemCountsQuery, itemsQuery, type ItemScope } from '@/features/items/items-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { useNow } from '@/lib/hooks/use-now';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { useListTitle } from '../_hooks/use-list-title';
import { attentionLabel, needsAttention, type FeedStatus } from '../_lib/feed-status';
import { LocalTime } from './local-time';
import { MarkAllRead } from './mark-all-read';
import { PageMenu } from './page-menu';

// A small red-outlined pill; a real border, so forced colours keep its outline.
const CHIP = 'inline-flex min-h-6 items-center gap-1.5 rounded-full border border-error px-2.5 align-middle font-semibold text-error';

interface ListHeaderProps {
    scope: ItemScope;
    title: string;
    color: string;
    titleRef?: Ref<HTMLHeadingElement>;
    // The feed's health (null: healthy or not a feed page), and whether its problem box is on the page to say it instead.
    status?: FeedStatus | null;
    problemBoxShown?: boolean;
    // The broken status a retry fixed this visit: the rule keeps its pill's line, unseen, as the box keeps its height.
    lastBroken?: FeedStatus;
    // The list's "Unread" filter, on the counts line; `filtered` while it is on.
    filter?: ReactNode;
    filtered?: boolean;
}

export function ListHeader(props: ListHeaderProps) {
    const { scope, title: initialTitle, color: initialColor, titleRef, status = null, problemBoxShown = false, lastBroken, filter, filtered = false } = props;
    const { title, color } = useListTitle(scope, { title: initialTitle, color: initialColor });
    const { data: categories } = useQuery(categoriesQuery);
    const { data: subscriptions } = useQuery(subscriptionsQuery);
    const { data: counts, isPending: countsPending } = useQuery(itemCountsQuery);
    const unread = categories ? unreadFor(scope, categories) : 0;
    const counted = counts && countsLine(unread, totalFor(scope, counts), { filtered });
    // The line's text stays countsLine's; only its "N unread" start is set in bold ink.
    const unreadLead = `${unread.toLocaleString()} unread`;
    const afterUnread = unread > 0 && counted?.startsWith(unreadLead) ? counted.slice(unreadLead.length) : null;

    // Read the newest loaded article without ever fetching: undefined until the list has loaded, null when it is empty.
    // The list's own options stay (a bare key would replace them for every reader of this cache entry); only `select` differs.
    const { data: newestSortAt } = useInfiniteQuery({
        ...itemsQuery(scope, null),
        enabled: false,
        select: (data) => data.pages[0]?.items[0]?.sortAt ?? null,
    });
    const now = useNow();
    const isBroken = status && status.kind !== 'stale';
    // Only while the box is away (offline, the strip takes its place): the box says it all, with its ways out.
    const chip = isBroken && !problemBoxShown && status.pill;
    const staleEnding = status?.kind === 'stale' && newestSortAt !== undefined && now !== null;
    const heldPill = problemBoxShown && !status ? lastBroken?.pill : undefined;
    const rule = <PageRule color={color} status={status ? { tone: status.kind === 'stale' ? 'quiet' : 'broken', pill: status.pill } : undefined} />;
    // All items names the broken feeds: one leads to its page, several to Settings' list of them.
    const brokenFeeds = scope.kind === 'all' ? (subscriptions?.subscriptions.filter(needsAttention) ?? []) : [];
    const onlyBroken = brokenFeeds.length === 1 ? brokenFeeds[0] : undefined;

    // A feed's trail names its category: the feed's own, or Uncategorized.
    const feedSubscription = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const feedCategoryId = scope.kind === 'feed' ? (feedSubscription?.categoryId ?? UNCATEGORIZED) : undefined;
    const categoryId = scope.kind === 'category' ? scope.id : feedCategoryId;
    const categoryName = categoryId === UNCATEGORIZED ? UNCATEGORIZED_NAME : categories?.categories.find((entry) => entry.id === categoryId)?.name;
    // Uncategorized is built in: the sidebar draws it with the inbox icon, so its tile and crumb do too.
    const categoryIcon = categoryId === UNCATEGORIZED ? ('empty-inbox' as const) : undefined;
    const categoryColor = scope.kind === 'category' ? color : fieldOrNone(categories?.categories.find((entry) => entry.id === categoryId)?.color).color;
    const trailCategory =
        categoryId && categoryName
            ? { name: categoryName, color: categoryColor, href: scope.kind === 'feed' ? readerCategoryHref(categoryId) : undefined, icon: categoryIcon }
            : undefined;

    return (
        <header className="flex flex-col gap-3">
            {scope.kind !== 'all' && <Trail home={READER_HOME} category={trailCategory} feed={scope.kind === 'feed' ? { id: scope.id, title, iconUrl: feedSubscription?.iconUrl } : undefined} />}
            <div className="flex items-center gap-3">
                {scope.kind === 'all' && <AllItemsTile />}
                {scope.kind === 'category' && <CategoryTile color={color} icon={categoryIcon} />}
                {scope.kind === 'feed' && <FeedSticker feedId={scope.id} title={title} size="header" iconUrl={feedSubscription?.iconUrl} />}
                <h1 ref={titleRef} tabIndex={-1} className="type-headline min-w-0 wrap-anywhere">
                    {title}
                </h1>
                <span className="ml-auto flex-none">
                    <PageMenu scope={scope} title={title} />
                </span>
            </div>
            {/* A blank line holds the place while the totals load; with no total for this list, the line is left out. */}
            {countsPending ? (
                <p aria-hidden="true" className="min-h-9 text-meta">
                    &nbsp;
                </p>
            ) : (
                (counted || chip || staleEnding) && (
                    <p className="flex min-h-9 flex-wrap items-center gap-x-3.5 gap-y-1 text-meta text-muted">
                        <span>
                            {afterUnread !== null ? (
                                <>
                                    <span className="font-semibold text-ink">{unreadLead}</span>
                                    {afterUnread}
                                </>
                            ) : (
                                counted
                            )}
                            {chip && (
                                <>
                                    {/* The pill's own border sets it apart, so no "·" before it: a dot would be left alone when it wraps. */}
                                    {counted && ' '}
                                    <span className={`${CHIP} ml-1`}>
                                        {/* The box's own icon: a cloud for "can't reach", an alert for a broken address or a dead feed. */}
                                        <Icon name={status?.kind === 'failing' ? 'cloud-off' : 'error'} size="inline" />
                                        {chip}
                                    </span>
                                </>
                            )}
                            {staleEnding && (
                                <>
                                    {counted && ' '}
                                    <span className="inline-block max-w-full">
                                        {counted && '· '}
                                        {newestSortAt ? (
                                            <>
                                                last new article <LocalTime iso={newestSortAt} style="day" />
                                            </>
                                        ) : (
                                            'no articles yet'
                                        )}
                                    </span>
                                </>
                            )}
                        </span>
                        {/* The controls hold the line's end: when the counts change width ("N unread ·" goes at 0), nothing the reader
                            is reaching for moves. Mark first, so the filter sits at the edge whatever its count. */}
                        <span className="ml-auto flex flex-wrap items-center gap-x-3.5 gap-y-1">
                            <MarkAllRead scope={scope} name={title} />
                            {filter}
                        </span>
                    </p>
                )
            )}
            {brokenFeeds.length > 0 && (
                <p className="text-meta">
                    <TextLink
                        href={onlyBroken ? readerFeedHref(onlyBroken.feedId) : '/user/settings/subscriptions?view=feeds&status=attention'}
                        className="inline-flex min-h-6 items-center gap-1.5 text-error pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5"
                    >
                        <Icon name="error" size="inline" />
                        {attentionLabel(brokenFeeds.length)}
                    </TextLink>
                </p>
            )}
            {heldPill ? (
                <div className="grid items-center">
                    <div className="col-start-1 row-start-1">{rule}</div>
                    <div className="invisible col-start-1 row-start-1">
                        <PageRule color={color} status={{ tone: 'broken', pill: heldPill }} />
                    </div>
                </div>
            ) : (
                rule
            )}
        </header>
    );
}
