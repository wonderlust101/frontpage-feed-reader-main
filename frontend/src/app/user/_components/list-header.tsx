'use client';

// The top of a list page: the trail, an identity sticker, the live title, its layout (when there's room) and ⋯, the counts,
// then the page rule in the page's colour. Rename in ⋯ turns the title into a field, with nothing moving.

import { UNCATEGORIZED, type PageLayout } from '@frontpage/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { CategorySticker } from '@/components/ui/category-sticker';
import { PageRule, RULE_INK } from '@/components/ui/page-rule';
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
import { usePageLayout } from '../_hooks/use-page-layout';
import { attentionLabel, needsAttention, type FeedStatus } from '../_lib/feed-status';
import { layoutChoices } from '../_lib/layout-actions';
import { NO_FOCUS, useScreenLibrary } from '../_lib/shared-library';
import { LayoutSwitcher } from './layout-switcher';
import { LocalTime } from './local-time';
import { MarkAllRead } from './mark-all-read';
import { PageMenu } from './page-menu';
import { PageRename } from './page-rename';

// The title's cell, and the rename field's over it: a line of its own under the tile and "⋯" in a header under 16em, where
// a headline-sized word (about 1.5 body em a letter) would otherwise split between the tile and "⋯" at large text.
const TITLE_CELL = '@max-[16em]:col-span-3 @max-[16em]:col-start-1 @max-[16em]:row-start-2';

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
    const rule = <PageRule color={scope.kind === 'feed' ? color : RULE_INK} status={status ? { tone: status.kind === 'stale' ? 'quiet' : 'broken', pill: status.pill } : undefined} />;
    // All items names the broken feeds: one leads to its page, several to Settings' list of them.
    const brokenFeeds = scope.kind === 'all' ? (subscriptions?.subscriptions.filter(needsAttention) ?? []) : [];
    const onlyBroken = brokenFeeds.length === 1 ? brokenFeeds[0] : undefined;
    // The title as a field, and what a refused name reopens it with; its buttons and error take the counts line's place.
    const [rename, setRename] = useState<{ draft?: string; error?: string } | null>(null);
    const [footer, setFooter] = useState<HTMLDivElement | null>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const rowId = useId();
    const { setPageLayout } = useScreenLibrary(NO_FOCUS);
    const pageLayout = usePageLayout(scope);
    // Undo brings focus back to "⋯", which stays put while the list redraws; by id, as the menu's items are made in render,
    // where a ref may not be handed on. A page the lists don't hold has no layout.
    const refocusMenu = () => document.getElementById(rowId)?.querySelector<HTMLElement>('.row-menu-trigger')?.focus();
    const pickLayout = (layout: PageLayout | null) => void setPageLayout(scope, layout, refocusMenu);
    const layoutGroups = pageLayout.pageName ? [[layoutChoices(pageLayout, pickLayout)]] : [];
    const hiddenWhileRenaming = rename ? 'invisible' : '';
    const hasCountsLine = countsPending || Boolean(counted || chip || staleEnding);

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

    // A save lands on the title, Escape or Cancel on "⋯", each drawn again first.
    function endRename(focusOn: 'h1' | '.row-menu-trigger') {
        flushSync(() => setRename(null));
        rowRef.current?.querySelector<HTMLElement>(focusOn)?.focus();
    }

    return (
        <header className="@container flex flex-col gap-3">
            {scope.kind !== 'all' && <Trail home={READER_HOME} category={trailCategory} feed={scope.kind === 'feed' ? { id: scope.id, title, iconUrl: feedSubscription?.iconUrl } : undefined} parentOnlyOnPhone />}
            <div ref={rowRef} id={rowId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                {scope.kind === 'all' && <CategorySticker color="var(--color-field-lemon)" icon="all-items" />}
                {scope.kind === 'category' && <CategorySticker color={color} icon={categoryIcon} />}
                {scope.kind === 'feed' && <FeedSticker feedId={scope.id} title={title} size="header" iconUrl={feedSubscription?.iconUrl} />}
                {/* On its own line, a one-line title keeps the field's height, so Rename moves nothing below it. */}
                <h1
                    ref={titleRef}
                    tabIndex={-1}
                    className={`type-headline col-start-2 row-start-1 min-w-0 wrap-anywhere hyphens-auto ${TITLE_CELL} @max-[16em]:flex @max-[16em]:min-h-11 @max-[16em]:items-center ${hiddenWhileRenaming}`}
                >
                    {title}
                </h1>
                {/* The field covers the title and "⋯", both kept unseen: a name on two lines keeps the row's height,
                    and the field ends where the line under it does. */}
                {rename && (
                    <div className={`col-span-2 col-start-2 row-start-1 ${TITLE_CELL}`}>
                        <PageRename
                            scope={scope}
                            title={title}
                            {...rename}
                            footer={footer}
                            onSaved={() => endRename('h1')}
                            onCancel={() => endRename('.row-menu-trigger')}
                            onRefused={(draft, error) => setRename({ draft, error })}
                        />
                    </div>
                )}
                <span className={`col-start-3 row-start-1 flex items-center ${hiddenWhileRenaming}`}>
                    <PageMenu scope={scope} title={title} onRename={() => setRename({})} extraGroups={layoutGroups} />
                </span>
            </div>
            {/* The layout on its own row under the title, from the header's 18em up; a narrower header sets it from ⋯. */}
            <LayoutSwitcher scope={scope} className={`@max-[18em]:hidden ${hiddenWhileRenaming}`} />
            {(hasCountsLine || rename) && (
                <div className="grid grid-cols-1">
                    {/* A blank line holds the place while the totals load (two under 19rem, as the line below takes there); with no
                        total for this list, the line is left out. */}
                    {countsPending ? (
                        <p aria-hidden="true" className="col-start-1 row-start-1 min-h-9 text-meta @max-[19rem]:min-h-[calc(1lh+0.25rem+2.25rem)]">
                            &nbsp;
                        </p>
                    ) : (
                        hasCountsLine && (
                            // On a phone the count, mark read and the filter share one row (the total goes, mark read drops its number);
                            // under 19rem (a 320px phone; rem, as the header's own em is fluid) the controls always take a second row,
                            // which the loading line keeps too.
                            <p className={`col-start-1 row-start-1 flex min-h-9 flex-wrap items-center gap-x-3.5 gap-y-1 text-meta text-muted max-sm:gap-x-2 ${hiddenWhileRenaming}`}>
                                <span className="min-w-0">
                                    {afterUnread !== null ? (
                                        <>
                                            <span className="font-semibold whitespace-nowrap text-ink">{unreadLead}</span>
                                            <span className="max-sm:hidden">{afterUnread}</span>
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
                                <span className="ml-auto flex flex-wrap items-center justify-end gap-x-3.5 gap-y-1 max-sm:gap-x-2 @max-[19rem]:basis-full">
                                    <MarkAllRead scope={scope} name={title} />
                                    {filter}
                                </span>
                            </p>
                        )
                    )}
                    {/* The rename's Save, Cancel and error, over the line (kept, unseen, for its height): the buttons at its foot
                        and end, where its controls are, whether or not the error wraps beside them. */}
                    <div ref={setFooter} className="col-start-1 row-start-1 flex flex-wrap content-end items-end justify-end gap-x-3.5 gap-y-1 empty:hidden" />
                </div>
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
