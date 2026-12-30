'use client';

// The top of a list page: the trail, an identity sticker beside the live title and its counts, ⋯, one toolbar (the filter and
// layout, then mark read), then the page's neutral rule. Rename in ⋯ turns the title into a field, with nothing moving.

import { UNCATEGORIZED, type PageLayout } from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useEffectEvent, useId, useRef, useState, type ComponentType, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { CategorySticker } from '@/components/ui/category-sticker';
import { PageRule, RULE_INK } from '@/components/ui/page-rule';
import type { RowAction } from '@/components/ui/row-actions';
import { TextLink } from '@/components/ui/text-link';
import { Trail } from '@/components/ui/trail';
import { NO_FIELD } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { countsLine, totalFor, unreadFor } from '@/features/items/item-counts';
import type { ItemScope } from '@/features/items/items-query';
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated';
import { useNow } from '@/lib/hooks/use-now';
import { READER_HOME, readerCategoryHref, readerFeedHref, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { useListTitle } from '../_hooks/use-list-title';
import { useNewestArticle } from '../_hooks/use-newest-article';
import { usePageLayout } from '../_hooks/use-page-layout';
import { attentionLabel, attentionOf, needsAttention, type FeedStatus } from '../_lib/feed-status';
import { layoutChoices } from '../_lib/layout-actions';
import { ListRefreshContext } from '../_lib/list-refresh';
import { useLayoutActions } from '../_lib/shared-library';
import { UnreadCountContext } from '../_lib/unread-count';
import { LayoutSwitcher } from './layout-switcher';
import { LocalTime } from './local-time';
import { LostCountNote } from './lost-count-note';
import { MarkAllRead } from './mark-all-read';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { useLibrarySource } from '../_lib/library-source';

// The title's cell, and the rename field's over it: a line of its own under the tile and "⋯" in a header under 16em, where
// a headline-sized word (about 1.5 body em a letter) would otherwise split between the tile and "⋯" at large text.
const TITLE_CELL = '@max-[16em]:col-span-3 @max-[16em]:col-start-1 @max-[16em]:row-start-2';
// The count follows the title onto a line of its own there.
const COUNT_CELL = '@max-[16em]:col-span-3 @max-[16em]:col-start-1 @max-[16em]:row-start-3';

// What the page's ⋯ menu gets from the header: the live title, the way into Rename, and the Layout group.
export interface HeaderMenu {
    title: string;
    onRename: () => void;
    extraGroups: RowAction[][];
}

// What the page's rename field gets from the header: the live title, its place in the layout and what to do when it ends.
export interface RenameFieldProps {
    scope: ItemScope;
    title: string;
    draft?: string;
    error?: string;
    footer: HTMLElement | null;
    onSaved: () => void;
    onCancel: () => void;
    onRefused: (draft: string, error: string) => void;
}

export interface MarkReadProps {
    scope: ItemScope;
    name: string;
    unreadOnly: boolean;
}

interface ListHeaderProps {
    scope: ItemScope;
    title: string;
    color: string;
    // The page's ⋯ menu, drawn by the page that knows what its visitor may do.
    menu: (menu: HeaderMenu) => ReactNode;
    // The title as a field, for a page whose menu offers Rename (its `onRename` opens it); none for a page that can't rename.
    RenameField?: ComponentType<RenameFieldProps>;
    titleRef?: Ref<HTMLHeadingElement>;
    // The feed's health (null: healthy or not a feed page).
    status?: FeedStatus | null;
    // The list's "Unread" filter, at the toolbar's start; `filtered` while it is on.
    filter?: ReactNode;
    filtered?: boolean;
    // "Mark N as read", from a page whose list can be missing articles.
    MarkRead?: ComponentType<MarkReadProps>;
}

export function ListHeader(props: ListHeaderProps) {
    const { scope, title: initialTitle, color: initialColor, menu, RenameField, titleRef, filter, filtered = false, MarkRead = MarkAllRead } = props;
    const { status = null } = props;
    const source = useLibrarySource();
    const { title, color } = useListTitle(scope, { title: initialTitle, color: initialColor });
    const { data: categories, isPending: categoriesPending } = useQuery(source.categories);
    const { data: subscriptions } = useQuery(source.subscriptions);
    const { data: counts, isPending: countsPending } = useQuery(source.counts);
    // The line waits for both reads (an unread count not yet known must not say "All caught up"), and for hydration: counts
    // that landed before this page hydrated would make its first paint differ from the server's.
    const isHydrated = useIsHydrated();
    const { isLost } = use(UnreadCountContext);
    // Once lost, a phone keeps the note's height after the count comes back, so the buttons under it never move.
    const [wasLost, setWasLost] = useState(false);
    // The articles are from before a refresh that failed, so the line says from when, in the total's place.
    const { failure } = use(ListRefreshContext);
    const linePending = !isHydrated || countsPending || categoriesPending;
    const unread = categories ? unreadFor(scope, categories) : 0;
    // A list with no articles at all (an empty category) has nothing to filter, lay out or mark: its toolbar keeps its height,
    // unseen and inert, until there is something to act on.
    const isEmpty = isHydrated && counts !== undefined && totalFor(scope, counts) === 0;
    // A guest's page only reaches 30 days back, so its quiet feed says how far it looked.
    const isQuietFeed = isEmpty && source.isGuest && scope.kind === 'feed';
    const counted = counts && categories && (isQuietFeed ? 'No articles in the last 30 days' : countsLine(unread, totalFor(scope, counts), { filtered }));
    // The line's text stays countsLine's; only its "N unread" start is set in bold ink.
    const unreadLead = `${unread.toLocaleString()} unread`;
    // "All caught up" and its total, which a narrow header leaves out: on two lines it would push the list down.
    const [caughtUp, caughtUpTotal] = counted?.split(' · ') ?? [];
    const afterUnread = unread > 0 && counted?.startsWith(unreadLead) ? counted.slice(unreadLead.length) : null;

    if (isLost && !wasLost)
        setWasLost(true);

    const caughtUpRef = useRef<HTMLSpanElement>(null);
    const lastUnread = useRef<number | null>(null);
    const client = useQueryClient();
    // Shown again, the page is first drawn as it was left; the cache knows what was read meanwhile.
    const unreadNow = useEffectEvent(() => {
        const list = client.getQueryData(source.categories.queryKey);

        return list ? unreadFor(scope, list) : unread;
    });

    // Unread reaching 0 while the page is open (never on load): "All caught up" stamps on and the logo's dot hops once.
    useEffect(() => {
        if (linePending)
            return;

        const was = lastUnread.current;

        lastUnread.current = unreadNow();

        if (was !== null && was > 0 && unread === 0)
            celebrateCaughtUp(caughtUpRef.current);
    }, [unread, linePending]);

    // What was read while the reader was on another page is no news here.
    useEffect(() => () => {
        lastUnread.current = null;
    }, []);

    const newestSortAt = useNewestArticle(scope);
    const now = useNow();
    const staleEnding = status?.kind === 'stale' && newestSortAt !== undefined && now !== null;
    // All Items names the broken feeds: one leads to its page, several to Settings' list of them.
    const brokenFeeds = scope.kind === 'all' ? (subscriptions?.subscriptions.filter(needsAttention) ?? []) : [];
    const attention = attentionOf(brokenFeeds);
    const onlyBroken = brokenFeeds.length === 1 ? brokenFeeds[0] : undefined;
    // The title as a field, and what a refused name reopens it with; its buttons and error take the counts line's place.
    const [rename, setRename] = useState<{ draft?: string; error?: string } | null>(null);
    const [footer, setFooter] = useState<HTMLDivElement | null>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const rowId = useId();
    const { setPageLayout } = useLayoutActions();
    const pageLayout = usePageLayout(scope);
    // Undo brings focus back to "⋯", which stays put while the list redraws; by id, as the menu's items are made in render,
    // where a ref may not be handed on. A page the lists don't hold has no layout.
    const refocusMenu = () => document.getElementById(rowId)?.querySelector<HTMLElement>('.row-menu-trigger')?.focus();
    const pickLayout = (layout: PageLayout | null) => void setPageLayout(scope, layout, refocusMenu);
    const layoutGroups = pageLayout.pageName ? [[layoutChoices(pageLayout, pickLayout)]] : [];
    const menuArgs: HeaderMenu = { title, onRename: () => setRename({}), extraGroups: layoutGroups };
    const hiddenWhileRenaming = rename ? 'invisible' : '';
    // The front page without feeds says so itself (NoFeeds), as the server already knows.
    const hasNoFeeds = scope.kind === 'all' && subscriptions?.subscriptions.length === 0;
    // Kept empty when a read failed, so nothing below moves when it comes in.
    const hasCountsLine = !hasNoFeeds && (linePending || !counts || !categories || Boolean(counted || staleEnding));

    // A feed's trail names its category: the feed's own, or Uncategorized.
    const feedSubscription = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const feedCategoryId = scope.kind === 'feed' ? (feedSubscription?.categoryId ?? UNCATEGORIZED) : undefined;
    const categoryId = scope.kind === 'category' ? scope.id : feedCategoryId;
    const categoryName = categoryId === UNCATEGORIZED ? UNCATEGORIZED_NAME : categories?.categories.find((entry) => entry.id === categoryId)?.name;
    // Uncategorized is built in: the sidebar draws it with the inbox icon, so its tile and crumb do too.
    const categoryIcon = categoryId === UNCATEGORIZED ? ('empty-inbox' as const) : undefined;
    const categoryEntry = categories?.categories.find((entry) => entry.id === categoryId);
    const categorySlug = categoryId === UNCATEGORIZED ? UNCATEGORIZED : categoryEntry?.slug;
    const categoryColor = scope.kind === 'category' ? color : categoryEntry ? source.categoryColor(categoryEntry) : NO_FIELD.color;
    const trailCategory =
        categoryId && categoryName
            ? { name: categoryName, color: categoryColor, href: scope.kind === 'feed' && categorySlug ? readerCategoryHref(categorySlug) : undefined, icon: categoryIcon }
            : undefined;

    // A save lands on the title, Escape or Cancel on "⋯", each drawn again first.
    function endRename(focusOn: 'h1' | '.row-menu-trigger') {
        flushSync(() => setRename(null));
        rowRef.current?.querySelector<HTMLElement>(focusOn)?.focus();
    }

    return (
        <header className="@container flex flex-col gap-3">
            {scope.kind !== 'all' && <Trail home={READER_HOME} category={trailCategory} feed={scope.kind === 'feed' ? { id: scope.id, title, iconUrl: feedSubscription?.iconUrl } : undefined} parentOnlyOnPhone />}
            <div ref={rowRef} id={rowId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[minmax(2.75rem,auto)] items-center gap-x-3 gap-y-0.5 @max-[16em]:gap-y-3">
                {/* The sticker stands beside the title and its count, together. The title's row is the rename field's 44px, so
                    opening it moves nothing. */}
                <span className="flex @min-[16em]:row-span-2">
                    {scope.kind === 'all' && <CategorySticker color="var(--color-field-lemon)" icon="all-items" />}
                    {scope.kind === 'category' && <CategorySticker color={color} icon={categoryIcon} />}
                    {scope.kind === 'feed' && <FeedSticker feedId={scope.id} title={title} size="header" iconUrl={feedSubscription?.iconUrl} />}
                </span>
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
                {rename && RenameField && (
                    <div className={`col-span-2 col-start-2 row-start-1 ${TITLE_CELL}`}>
                        <RenameField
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
                <span data-tour="page-menu" className={`col-start-3 row-start-1 flex items-center ${hiddenWhileRenaming}`}>
                    {menu(menuArgs)}
                </span>
                {/* What the list holds, under its title; a blank line holds its place while the totals load. With no total for
                    this list, the line is left out. */}
                {hasCountsLine && (
                    <p className={`col-start-2 row-start-2 min-w-0 text-meta text-muted ${COUNT_CELL} ${hiddenWhileRenaming} ${isLost ? 'max-sm:hidden' : ''}`}>
                        {isLost ? (
                            // As the sidebar's rows show it; the note beside them has the words.
                            <>
                                <span aria-hidden="true">? unread</span>
                                <span className="sr-only">Unread count didn’t load</span>
                            </>
                        ) : linePending ? (
                            <span aria-hidden="true">&nbsp;</span>
                        ) : (
                            <>
                                {afterUnread !== null ? (
                                    <>
                                        <span className="font-semibold whitespace-nowrap text-ink">{unreadLead}</span>
                                        {failure ? <> · From <LocalTime iso={failure.from} style="recent" /></> : <span className="max-sm:hidden">{afterUnread}</span>}
                                    </>
                                ) : (
                                    <span ref={caughtUpRef} className="inline-block origin-left">
                                        {caughtUp}
                                        {caughtUpTotal && <span className="@max-[20em]:hidden"> · {caughtUpTotal}</span>}
                                    </span>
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
                            </>
                        )}
                    </p>
                )}
            </div>
            {/* Back again, the count's line takes 1lh and 2px of the room kept. */}
            {wasLost && (
                <div inert={!isLost} className={`text-meta sm:hidden ${isLost ? '' : 'invisible -mt-[calc(1lh+2px)]'}`}>
                    <LostCountNote />
                </div>
            )}
            {/* One toolbar: how the list is shown at the start (the filter, then the layout, which a phone sets from ⋯), the one
                action that changes it at the end, so nothing the reader reaches for moves when the counts change. The rename's
                Save, Cancel and error take its place (kept, unseen, for its height), at its end. */}
            <div className="grid grid-cols-1">
                <div inert={isEmpty} className={`col-start-1 row-start-1 flex min-h-9 flex-wrap items-start gap-x-3.5 gap-y-2 max-sm:gap-x-2 ${hiddenWhileRenaming} ${isEmpty ? 'invisible' : ''}`}>
                    {filter}
                    {/* It takes the free space, so its "from" note drops under the group before mark read leaves the line. */}
                    <LayoutSwitcher scope={scope} className="min-w-min! flex-[1_1_0%] max-sm:hidden [&_[role=radiogroup]]:h-9 pointer-coarse:[&_[role=radiogroup]]:h-11" />
                    <span className="ml-auto flex min-h-9 items-center">
                        <MarkRead scope={scope} name={title} unreadOnly={filtered} />
                    </span>
                </div>
                <div ref={setFooter} className="col-start-1 row-start-1 flex flex-wrap content-end items-end justify-end gap-x-3.5 gap-y-1 empty:hidden" />
            </div>
            {brokenFeeds.length > 0 && (
                <p className="text-meta">
                    <TextLink
                        href={onlyBroken ? readerFeedHref(onlyBroken.slug) : `${SUBSCRIPTIONS_PAGE}?view=feeds&status=attention`}
                        className={`inline-flex min-h-6 items-center gap-1.5 ${attention.needsReader ? 'text-error' : 'text-warning'} pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5`}
                    >
                        <Icon name="error" size="inline" />
                        {attentionLabel(attention)}
                    </TextLink>
                </p>
            )}
            <PageRule color={RULE_INK} />
        </header>
    );
}

// A Play moment: the line stamps on (from 115%, turned -3°, 400ms) and the header logo's dot hops (450ms), both on the
// spring. Reduced motion: the line fades in, the dot stays still.
function celebrateCaughtUp(line: HTMLElement | null) {
    if (isMotionReduced()) {
        line?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });

        return;
    }

    line?.animate([{ opacity: 0, scale: '1.15', rotate: '-3deg' }, { opacity: 1, scale: '1', rotate: '0deg' }], { duration: 400, easing: tokenEasing('spring') });
    document.querySelector('header [data-logo-dot]')?.animate([{ scale: '1' }, { scale: '1.6', offset: 0.4 }, { scale: '1' }], { duration: 450, easing: tokenEasing('spring') });
}
