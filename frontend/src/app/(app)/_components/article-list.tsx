'use client';

// An article list: date-headed days of rows in the page's layout from the query cache (the server's first page when the cache
// has none), with Load more at its foot. The server draws it too once it knows the reader's zone (server-clock); else the skeleton.

import { UNCATEGORIZED, type ItemListResponse, type PageLayout } from '@frontpage/shared';
import { hashKey, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { ListEmpty } from '@/features/items/components/list-empty';
import { ArticleListSkeleton } from '@/features/items/components/article-list-skeleton';
import { DateHeading, dayStripe } from '@/features/items/components/date-heading';
import { groupByDay, rowTime } from '@/features/items/day-groups';
import { totalFor, unreadFor } from '@/features/items/item-counts';
import type { ItemScope } from '@/features/items/items-query';
import type { RequestFailure } from '@/lib/api/browser';
import { useFreshOnReturn } from '../_hooks/use-fresh-on-return';
import { useMissingLists } from '../_hooks/use-missing-lists';
import { emptyKind, guestEmptyKind } from '../_lib/empty-kind';
import { needsAttention } from '../_lib/feed-status';
import { focusHeadingIfLost } from '../_lib/focus-page-heading';
import type { ItemViewProps } from '../_lib/item-view';
import { listEndState } from '../_lib/list-end-state';
import { nextUnread } from '../_lib/next-unread';
import { useReaderNav, useReaderNavStore } from '../_lib/reader-nav-store';
import { useListClock } from '../_lib/server-clock';
import { AddFeedButton } from './add-feed';
import { ArticleListRow } from './article-list-row';
import { CardListItem } from './card-list-item';
import { ListEnd } from './list-end';
import { ListLoadError, readFailure } from './list-load-error';
import { MediaListRow } from './media-list-row';
import { NoFeeds } from './no-feeds';
import { useLibrarySource } from '../_lib/library-source';
import { UnreadCountContext } from '../_lib/unread-count';

interface ArticleListProps {
    scope: ItemScope;
    layout: PageLayout;
    // Only unread articles: rows read meanwhile stay, drawn read, until the list is left or the filter changes.
    unreadOnly?: boolean;
    // The list's live name, for the empty state's copy.
    name: string;
    color: string;
    firstPage: Promise<ItemListResponse | null>;
    titleRef: RefObject<HTMLHeadingElement | null>;
    // Turns the filter off, from the caught-up state.
    onShowAll?: () => void;
    // Over the first day, while there are rows: what the page adds there. It must take no room.
    top?: ReactNode;
    // Under "That's everything", once every article is loaded: what the page adds below them.
    end?: ReactNode;
}

const EMPTY_PAGES_READ = 5;

const NO_IDS: readonly string[] = [];

const ITEM_VIEW = { list: ArticleListRow, media: MediaListRow, cards: CardListItem } satisfies Record<PageLayout, ComponentType<ItemViewProps>>;

export function ArticleList({ scope, layout, unreadOnly = false, name, color, firstPage, titleRef, onShowAll, top, end }: ArticleListProps) {
    const source = useLibrarySource();
    const client = useQueryClient();
    // A revisit draws from the cache at once and never waits for the server's copy; use() may sit in a condition.
    const first = client.getQueryData(source.items(scope, null, unreadOnly).queryKey) ? null : use(firstPage);
    const query = useInfiniteQuery(source.items(scope, first, unreadOnly));
    // A feed's "has pictures" flag, on its first page only, read without ever fetching (as ListHeader reads that page).
    const { data: firstHasPictures } = useInfiniteQuery({
        ...source.items(scope, null, unreadOnly),
        enabled: false,
        select: (data) => data.pages[0]?.hasPictures ?? null,
    });
    // Counted here: an empty page more leaves the list's own data as it was, which draws nothing anew.
    const { data: pagesRead = 0 } = useInfiniteQuery({ ...source.items(scope, null, unreadOnly), enabled: false, select: (data) => data.pages.length });
    const { data: counts } = useQuery(source.counts);
    // The sidebar's unread count for this list: what a filtered list holds and still has to read.
    const { isLost } = use(UnreadCountContext);
    const { data: categories } = useQuery(source.categories);
    // A guest's hold 0 for everything until the counts are in.
    const counted = isLost || (source.isGuest && !counts) ? undefined : categories;
    const unreadNow = counted && unreadFor(scope, counted);
    const { data: subscriptions } = useQuery(source.subscriptions);
    const clock = useListClock(query.dataUpdatedAt);
    const { announce } = useFeedbackActions();
    const readerNav = useReaderNavStore();
    // What Show put in this list since it was read.
    const newIds = useReaderNav((state) => state.listNews[hashKey(source.items(scope, null, unreadOnly).queryKey)]?.newIds) ?? NO_IDS;
    const listRef = useRef<HTMLDivElement>(null);
    // The failure on screen while Try Again reads the list again.
    const [retrying, setRetrying] = useState<RequestFailure | null>(null);
    const retry = useTryAgain(!query.data && query.isError);
    const missing = useMissingLists();
    // The sidebar's lists were gone too when Try Again was pressed: its card stays until every answer is in.
    const [isRetryingEverything, setRetryingEverything] = useState(false);
    const isEverythingMissing = (missing.categories && missing.feeds) || (retry.state.isBusy && isRetryingEverything);
    // Where the page being loaded starts, what had focus when it was asked for and whether to move it (never for an
    // auto-load), until its rows are on screen. Hiding or leaving the list drops it, so focus never moves on return.
    const loading = useRef<{ from: number; focus: Element | null; moveFocus: boolean } | null>(null);
    // A snapshot, not derived data: H22 reads the flag once per page load, so a refetch never restyles the cards. Kept
    // with its page, so another feed's page reads its own.
    const [pictures, setPictures] = useState<{ pageKey: string; hasPictures: boolean } | null>(null);
    const pageKey = source.items(scope, null).queryKey.join('/');

    if (typeof firstHasPictures === 'boolean' && pictures?.pageKey !== pageKey)
        setPictures({ pageKey, hasPictures: firstHasPictures });

    // Band cards only on a text feed's own page (E1), and its skeleton's ghosts once the flag is known.
    const variant = scope.kind === 'feed' && pictures?.pageKey === pageKey && !pictures.hasPictures ? 'band' : 'picture';

    useFreshOnReturn(scope, unreadOnly);

    // A layout changed from this tab keeps the row that was at the top where it was (a change from another tab has no
    // anchor), before the new layout is painted. The row that had focus was drawn anew, so its title takes focus back,
    // only while focus is nowhere: Undo may have sent it to its own control.
    useLayoutEffect(() => {
        const anchor = readerNav.getState().takeLayoutAnchor();
        const title = (shortId: string) => listRef.current?.querySelector<HTMLElement>(`article h3 a[href$="/${CSS.escape(shortId)}"]`);
        const article = anchor && title(anchor.shortId)?.closest('article');
        const focused = anchor?.focusedId && title(anchor.focusedId);

        // A page still at its top stays there: the new layout starts from its header, not mid-list.
        if (anchor && article && !anchor.atTop)
            window.scrollBy(0, article.getBoundingClientRect().top - anchor.top);

        if (focused && (document.activeElement === null || document.activeElement === document.body))
            focused.focus({ preventScroll: true });
    }, [layout, readerNav]);

    useEffect(() => () => {
        loading.current = null;
    }, []);

    // After the commit that draws a loaded page: say how many came, then focus the first one on the next frame, so the
    // move doesn't cut the announcement off. Only when focus is still where Load more left it: never mid-typing elsewhere.
    useEffect(() => {
        const mark = loading.current;
        const rows = listRef.current?.querySelectorAll('article');
        const article = mark === null ? undefined : rows?.[mark.from];

        if (mark === null || !rows || !article)
            return;

        const added = rows.length - mark.from;

        loading.current = null;
        announce(`${added} more ${added === 1 ? 'article' : 'articles'}`);

        requestAnimationFrame(() => {
            const active = document.activeElement;

            // An auto-load never moves focus, unless it has landed on Load more meanwhile: its next Enter would skip these rows.
            if (mark.moveFocus ? active === mark.focus || active === null || active === document.body : active?.hasAttribute('data-load-more'))
                (article.querySelector<HTMLElement>('h3 a') ?? article).focus();
        });
    });

    // Back from the reader asks for the row it opened: once that row is drawn, its title takes focus where the list's scroll
    // came back to, so the next Tab carries on from it. Only while focus is nowhere: it never takes focus from elsewhere.
    useEffect(() => {
        const nav = readerNav.getState();
        const link = nav.returnTo === null ? null : listRef.current?.querySelector<HTMLElement>(`article h3 a[href$="/${CSS.escape(nav.returnTo)}"]`);

        if (!link)
            return;

        nav.setReturnTo(null);

        if (document.activeElement === null || document.activeElement === document.body) {
            link.focus({ preventScroll: true });

            // A rotation or resize can change Cards' columns and move the card off screen or under the sticky headings (its
            // scroll margin); one fully clear of both stays where it is. A frame later: the browser restores the list's old
            // scroll after this effect.
            const card = link.closest('article');

            requestAnimationFrame(() => {
                if (!card?.isConnected)
                    return;

                const { top, bottom } = card.getBoundingClientRect();
                const clearOf = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;

                if (top < clearOf || bottom > window.innerHeight)
                    card.scrollIntoView({ block: 'nearest' });
            });
        }
    });

    async function loadMore({ moveFocus }: { moveFocus: boolean }) {
        const before = query.data?.length ?? 0;

        loading.current = { from: before, focus: document.activeElement, moveFocus };

        // An auto-load joins a read already in flight rather than cancel it, so two quick sightings make one request.
        const result = await query.fetchNextPage(moveFocus ? undefined : { cancelRefetch: false });

        // Nothing new to draw (a failure, or only repeats): no rows will consume the mark.
        if (result.isFetchNextPageError || (result.data?.length ?? 0) <= before)
            loading.current = null;

        if (result.isFetchNextPageError)
            announce('Couldn’t load more.');
    }

    // A re-read of a failed first page puts the query back to pending, which would swap the error for the skeleton and
    // drop focus; the failure is kept here until the re-read ends, so Try again stays on screen, busy.
    function tryAgain(failure: RequestFailure, { isPressed }: { isPressed: boolean }) {
        setRetrying(failure);
        setRetryingEverything(isEverythingMissing);
        retry.run(() =>
            Promise.all([
                query.refetch(),
                isEverythingMissing && client.refetchQueries({ queryKey: source.categories.queryKey }),
                isEverythingMissing && client.refetchQueries({ queryKey: source.subscriptions.queryKey }),
            ]).finally(() => {
                setRetrying(null);

                if (isPressed)
                    focusHeadingIfLost();
            }));
    }

    // A first page or a next one that never loaded: loaded rows stay still (A2), and a click already reading it again wins.
    const readAgainOnline = useEffectEvent(() => {
        if (!query.data && query.isError && !retrying)
            tryAgain(readFailure(query.error), { isPressed: false });
        else if (query.isFetchNextPageError && !query.isFetchingNextPage)
            void loadMore({ moveFocus: false });
    });

    useEffect(() => {
        window.addEventListener('online', readAgainOnline);

        return () => window.removeEventListener('online', readAgainOnline);
    }, []);

    // A guest's Unread filter runs in the browser, so a page can come back with nothing left on it while later ones have some.
    // shortcut: looks through EMPTY_PAGES_READ pages by itself, then Load more asks; an unread filter in the guest API ends this.
    const isEmptySoFar = query.data?.length === 0;
    const isLookingFurther = isEmptySoFar && query.hasNextPage && !query.isFetchNextPageError && pagesRead < EMPTY_PAGES_READ;
    const lookFurther = useEffectEvent(() => void query.fetchNextPage({ cancelRefetch: false }));

    useEffect(() => {
        if (isLookingFurther)
            lookFurther();
    }, [isLookingFurther, pagesRead]);

    // The list keeps still, but nothing is on screen to move: articles counted since it was read are asked for, once a count.
    const isBehind = isEmptySoFar && !query.hasNextPage && (unreadNow ?? 0) > 0;
    const catchUp = useEffectEvent(() => void query.refetch({ cancelRefetch: false }));

    useEffect(() => {
        if (isBehind)
            catchUp();
    }, [isBehind, unreadNow]);

    function backToTop() {
        window.scrollTo({ top: 0 });
        titleRef.current?.focus({ preventScroll: true });
    }

    if (!clock || (query.isPending && !retrying))
        return <ArticleListSkeleton scope={scope.kind} layout={layout} variant={variant} stripe={dayStripe(scope, color)} />;

    if (!query.data) {
        const failure = query.isPending && retrying ? retrying : readFailure(query.error);

        return (
            <ListLoadError
                missing={isEverythingMissing ? missing : undefined}
                failure={failure}
                retry={retry.state}
                onTryAgain={() => tryAgain(failure, { isPressed: true })}
            />
        );
    }

    if (isLookingFurther)
        return <ArticleListSkeleton scope={scope.kind} layout={layout} variant={variant} stripe={dayStripe(scope, color)} />;

    const items = query.data;

    if (items.length === 0 && !query.hasNextPage) {
        const feed = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
        const total = counts ? totalFor(scope, counts) : null;
        const kind = source.isGuest ? guestEmptyKind(scope, unreadOnly, total) : emptyKind(scope, subscriptions?.subscriptions ?? null, unreadOnly);

        return (
            <ListEmpty
                addFeed={<AddFeedButton className="justify-center max-sm:w-full" />}
                noFeeds={scope.kind === 'all' ? <NoFeeds /> : undefined}
                kind={kind}
                isGuest={source.isGuest}
                name={name}
                pageColor={color}
                siteUrl={feed?.siteUrl}
                isBroken={!!feed && needsAttention(feed)}
                categoryId={scope.kind === 'category' && scope.id !== UNCATEGORIZED ? scope.id : undefined}
                hasUncategorized={!!subscriptions?.subscriptions.some((entry) => entry.categoryId === null)}
                isEverythingRead={scope.kind === 'all' || counted?.unreadTotal === 0}
                nextUp={counted && nextUnread(scope, counted)}
                onShowAll={onShowAll}
            />
        );
    }

    // Filtered, the list is what was unread when it loaded: what's still unread, plus the rows read here since (they stay).
    const readHere = unreadOnly ? items.filter((item) => item.isRead).length : 0;
    const total = unreadOnly ? (unreadNow === undefined ? null : unreadNow + readHere) : counts ? totalFor(scope, counts) : null;
    const endCount = unreadOnly && unreadNow !== undefined ? (unreadNow > 0 ? `${unreadNow.toLocaleString()} unread` : 'You’re all caught up') : undefined;
    const { now, options } = clock;
    const groups = groupByDay(items, now, options);
    const ItemView = ITEM_VIEW[layout];
    // The list's first picture is the first one seen on arrival: it loads at once, ahead of the rest.
    const firstPicture = items.find((item) => item.imageUrl !== null)?.id;
    const endState = listEndState(query, items.length, total);

    return (
        <div>
            {/* Outside the list's box: in Cards it is a container, which some browsers would pin a phone's fixed button to. */}
            {top}
            <div ref={listRef} data-layout={layout} className="article-list">
                <div>
                    {groups.map((group, index) => {
                        const count = group.items.length;
                        const unread = group.items.filter((item) => !item.isRead).length;
                        // Newest first, so only the last day can be cut off by Load more (D4).
                        const isCut = index === groups.length - 1 && query.hasNextPage;
                        const size = isCut ? `${count} shown so far` : `${count} ${count === 1 ? 'article' : 'articles'}`;
                        // The ink pill means unread, as in the sidebar: empty when the day is read (its box stays).
                        const spoken = unread > 0 ? `${unread} unread of ${size}` : size;

                        return (
                            <section key={group.key} className="day-group">
                                <DateHeading group={group} stripe={dayStripe(scope, color)} unread={unread} spokenCount={spoken} />
                                <ul className="day-list @container">
                                    {group.items.map((item) => {
                                        const { label, dateTime, full } = rowTime(item.sortAt, group.kind, now, options);

                                        return (
                                            <ItemView
                                                key={item.id}
                                                item={item}
                                                scope={scope}
                                                timeLabel={label}
                                                dateTime={dateTime}
                                                fullTime={full}
                                                isNew={!item.isRead && newIds.includes(item.id)}
                                                variant={variant}
                                                priority={item.id === firstPicture}
                                            />
                                        );
                                    })}
                                </ul>
                            </section>
                        );
                    })}
                </div>
                <ListEnd
                    state={endState}
                    shown={items.length}
                    total={total}
                    countText={endCount}
                    onLoadMore={() => loadMore({ moveFocus: true })}
                    onAutoLoad={() => void loadMore({ moveFocus: false })}
                    onBackToTop={backToTop}
                />
                {endState.kind === 'end' && end}
            </div>
        </div>
    );
}
