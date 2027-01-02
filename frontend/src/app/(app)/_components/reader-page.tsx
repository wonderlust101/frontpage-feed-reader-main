'use client';

// One article read in its list: from the cache, else the server's read (which then seeds it), with Back, the facts, the
// neighbour window and the overlay bars. A step to a neighbour mounts a new page, which takes focus at the top (FR-14).

import type { ItemResponse } from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { ArticleEnd, ArticleFacts, ArticleView, ArticleViewByline, LinkOnlyNotice } from '@/features/items/components/article-view';
import { RULE_PENDING } from '@/components/ui/page-rule';
import { NO_FIELD } from '@/features/categories/fields';
import { totalFor } from '@/features/items/item-counts';
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated';
import type { ItemScope } from '@/features/items/items-query';
import { withCachedReads } from '@/features/items/read-sync';
import { RequestError, type RequestFailure } from '@/lib/api/browser';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { HICCUP, StatePage } from '@/components/feedback/state-page';
import { STILL_FAILING, TryAgainButton, TryAgainNote } from '@/components/feedback/try-again';
import { failureMessage } from '@/lib/failure-message';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { useCanonicalAddress } from '../_hooks/use-canonical-address';
import { useMovedNotice } from '../_hooks/use-moved-notice';
import { useReaderBars } from '../_hooks/use-reader-bars';
import { useCategory, useReaderList } from '../_hooks/use-reader-list';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { useReadActions } from '../_lib/shared-library';
import { ArticleBody } from './article-body';
import { focusHeadingIfLost } from '../_lib/focus-page-heading';
import { readFailure } from './list-load-error';
import { NeighbourWindow } from './neighbour-window';
import { ReaderBackLink, ReaderBackRow } from './reader-back-row';
import { ReaderBars } from './reader-bars';
import { ReaderGone } from './reader-gone';
import { ReaderLoading } from './reader-loading';
import { ReaderControlsPlaceholder, ReaderTextControls } from './reader-text-controls';
import { useLibrarySource } from '../_lib/library-source';

interface ReaderPageProps {
    scope: ItemScope;
    shortId: string;
    // The server's read; null when the article (or the list) isn't the reader's, undefined when the API couldn't say
    // (the browser reads it again).
    response: Promise<ItemResponse | null | undefined>;
    // The Aa popup's foot (the Reading page's link for a reader), and what the page adds in the reading column after the
    // article's end (under Next in …).
    settingsLink?: ReactNode;
    afterEnd?: ReactNode;
    // Under the Back row, over the title: the tour's offer, for a reader.
    note?: ReactNode;
    // On Discover: whether the reader follows the article's feed. Only then can it be marked read or unread. No neighbours
    // there; the page brings its own parts instead: under and beside the feed's name in the byline, before Aa and ⋯ in the bar
    // that follows while reading, right after the article's last line, and in the margin under the facts.
    isFollowed?: boolean;
    underFeed?: ReactNode;
    besideFeed?: ReactNode;
    inBar?: ReactNode;
    afterLastLine?: ReactNode;
    inMargin?: ReactNode;
}

export function ReaderPage(props: ReaderPageProps) {
    const { scope, shortId, response, settingsLink, afterEnd, note, isFollowed, underFeed, besideFeed, inBar, afterLastLine, inMargin } = props;
    const source = useLibrarySource();
    const client = useQueryClient();

    useMovedNotice();
    useCanonicalAddress(scope, shortId);

    // A revisit draws from the cache at once and never waits for the server's copy; use() may sit in a condition.
    const cached = client.getQueryData(source.item(scope, shortId).queryKey);
    const first = cached ? null : use(response);
    const goneOnServer = !cached && first === null;
    const query = useQuery({ ...source.item(scope, shortId, first ? withCachedReads(client, first) : null), enabled: !goneOnServer });
    // As on the list: a re-read puts the query back to pending, so the failure stays on screen (busy) until it ends.
    const [retrying, setRetrying] = useState<RequestFailure | null>(null);
    const retry = useTryAgain(!query.data && query.isError);
    const { data: cachedCounts } = useQuery(source.counts);
    // Counts a guest's shell worked out may land before this page hydrates; its first paint stays the server's.
    const counts = useIsHydrated() ? cachedCounts : undefined;
    const list = useReaderList(scope);
    const category = useCategory(query.data?.item.feed.categoryId);
    const readerNav = useReaderNavStore();
    const titleRef = useRef<HTMLHeadingElement>(null);
    const listHref = source.places.list(scope);
    // A callback ref through state: the article (and its end window) mounts after the loading state, and an effect on a
    // ref object would never see it arrive. While the end window shows, the margin window's neighbours step back.
    const [endWindow, setEndWindow] = useState<HTMLDivElement | null>(null);
    const [endInView, setEndInView] = useState(false);
    // On a short article the end window is on screen from the start; stepping back then would read as disabled, so it
    // waits for the reader's first scroll.
    const [scrolled, setScrolled] = useState(false);
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();
    // The article this page has already marked read on showing: once only, so "Mark unread" holds while the page stays
    // (Next keeps a page and shows it again, which runs its effects again).
    const markedOnShow = useRef<string | null>(null);
    const article = query.data?.item;
    const bars = useReaderBars(titleRef, article?.id);

    // Showing the article reads it. Never for a prefetch or the server's render: neither runs this page's effects.
    const markShown = useEffectEvent(async () => {
        if (!article || isFollowed === false || markedOnShow.current === article.id)
            return;

        markedOnShow.current = article.id;

        if (!article.isRead)
            await setRead([article], true);
    });

    useEffect(() => {
        void markShown();
    }, [article?.id]);

    useEffect(() => {
        const onScroll = () => setScrolled(true);

        window.addEventListener('scroll', onScroll, { once: true, passive: true });

        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        if (!endWindow)
            return;

        const observer = new IntersectionObserver(([entry]) => setEndInView(entry?.isIntersecting ?? false));

        observer.observe(endWindow);

        return () => observer.disconnect();
    }, [endWindow]);

    // Runs as this page shows (a step mounts a new one; Next re-shows a kept one). After a step: the top, focus on the
    // title, and Back's memory follows along. Otherwise that memory holds only if this list's row opened this article.
    useEffect(() => {
        const nav = readerNav.getState();
        const from = nav.openedFrom;

        nav.setReturnTo(null);

        if (nav.steppedTo === shortId) {
            nav.setSteppedTo(null);
            window.scrollTo(0, 0);
            titleRef.current?.focus();

            if (from?.href === listHref)
                nav.setOpenedFrom({ href: listHref, shortId });
        } else {
            nav.setSteppedTo(null);

            if (from?.href !== listHref || from.shortId !== shortId)
                nav.setOpenedFrom(null);
            // Opened from its list's row: focus starts at the title, not on the hidden list behind it.
            else if (document.activeElement === null || document.activeElement === document.body)
                titleRef.current?.focus({ preventScroll: true });
        }

        // Left another way than Back (the browser's back, say): the list still gets its row back, as Back gives it. A step
        // to a neighbour clears this again as that page shows.
        return () => {
            const left = readerNav.getState();

            if (left.openedFrom?.href === listHref && left.openedFrom.shortId === shortId)
                left.setReturnTo(shortId);
        };
    }, [readerNav, shortId, listHref]);

    // The browser's read answers 404 when the article went meanwhile (a reload after unsubscribing, say).
    if (goneOnServer || (query.error instanceof RequestError && query.error.failure.status === 404))
        return <ReaderGone scope={scope} shortId={shortId} />;

    if (!query.data) {
        // Not the account's fault (that page is the shell's): this article didn't load, with Back and Try again.
        if (query.isError || retrying) {
            const failure = query.isPending && retrying ? retrying : readFailure(query.error);
            const tryAgain = () => {
                setRetrying(failure);
                retry.run(() => query.refetch().finally(() => {
                    setRetrying(null);
                    focusHeadingIfLost();
                }));
            };

            return (
                <div data-load-error className="flex flex-col">
                    <ReaderBackRow scope={scope} shortId={shortId} />
                    <StatePage tone="error" kind="article" line={failureMessage(failure, {}, retry.state.failedTries > 1 ? STILL_FAILING : HICCUP)} isFramed>
                        <div className="flex flex-col items-start gap-3.5">
                            <TryAgainButton isBusy={retry.state.isBusy} onTryAgain={tryAgain} className="max-sm:w-full" />
                            <TryAgainNote state={retry.state} />
                        </div>
                    </StatePage>
                </div>
            );
        }

        return <ReaderLoading scope={scope} shortId={shortId} note={note} />;
    }

    const { item, newer, older } = query.data;

    async function toggleRead() {
        const isRead = !item.isRead;

        // No toast: the same menu item flips it back.
        if (await setRead([item], isRead))
            toasts.announce(isRead ? 'Marked as read' : 'Kept unread');
    }

    const isDiscover = isFollowed !== undefined;
    const hrefFor = (shortId: string) => source.places.article(scope, shortId);
    const onStep = (shortId: string) => readerNav.getState().setSteppedTo(shortId);
    const facts = (form: 'list' | 'line') => (
        <ArticleFacts
            publishedAt={item.publishedAt}
            sortAt={item.sortAt}
            updatedAt={item.updatedAt}
            readingMinutes={item.hasFullContent ? item.readingMinutes : null}
            author={isDiscover ? item.author : null}
            form={form}
        />
    );
    const neighbours = (form: 'margin' | 'end'): ReactNode => (
        <NeighbourWindow
            listName={list.name}
            color={list.color}
            count={counts ? totalFor(scope, counts) : null}
            newer={newer}
            current={item}
            older={older}
            hrefFor={hrefFor}
            form={form}
            fadeNeighbours={form === 'margin' && endWindow !== null && endInView && scrolled}
            onStep={onStep}
        />
    );

    // Aa and ⋯, in whichever of the three places is active (one at a time).
    const controls = (
        <ReaderTextControls
            item={item}
            onToggleRead={isFollowed === false ? undefined : () => void toggleRead()}
            isTunerOpen={bars.isTunerOpen}
            onTunerOpenChange={bars.setTunerOpen}
        >
            {settingsLink}
        </ReaderTextControls>
    );

    return (
        <>
            <ReaderBars
                titleRef={titleRef}
                bars={bars}
                backRow={<ReaderBackRow scope={scope} shortId={shortId} categoryId={item.feed.categoryId} inBar />}
                // Only the arrow where the bar is narrow; "Back" stays its name.
                back={<ReaderBackLink scope={scope} shortId={shortId} className="min-h-11 min-w-11 rounded-control px-2.5 hover:bg-ink/6 @max-[30em]:[&>span]:sr-only" />}
                title={item.title}
                controls={controls}
                beforeControls={inBar}
            />
            <ArticleView
                titleRef={titleRef}
                lead={
                    // One article bar at a time: while a bar holds the controls, the row keeps its place but not its
                    // links, so focus never lands on them under the bar that repeats them.
                    <>
                        <div inert={bars.active !== 'row'} className={bars.active === 'row' ? '' : 'invisible'}>
                            <ReaderBackRow scope={scope} shortId={shortId} categoryId={item.feed.categoryId} controls={bars.active === 'row' ? controls : <ReaderControlsPlaceholder />} />
                        </div>
                        {note}
                    </>
                }
                title={<span lang={item.feed.language ?? undefined}>{item.title}</span>}
                byline={<ArticleViewByline feed={item.feed} feedHref={source.places.feed(item.feed.slug)} itemId={item.id} color={scope.kind === 'all' ? list.color : (category?.color ?? (item.feed.categoryId === null ? NO_FIELD.color : RULE_PENDING))} author={item.author} facts={facts('line')} under={underFeed} beside={besideFeed} />}
                facts={
                    <>
                        {/* The byline's facts line carries these for a screen reader (heard before the body). */}
                        <div aria-hidden="true">{facts('list')}</div>
                        {isDiscover ? inMargin : neighbours('margin')}
                    </>
                }
                end={
                    // An article with nothing to read has no opening to finish: its notice already says where the rest is.
                    <ArticleEnd
                        feedTitle={item.feed.title}
                        url={item.url}
                        hasFullContent={item.hasFullContent || item.isLinkOnly}
                        afterLastLine={afterLastLine}
                        endRef={setEndWindow}
                    >
                        {!isDiscover && neighbours('end')}
                    </ArticleEnd>
                }
                after={afterEnd}
            >
                {item.isLinkOnly ? <LinkOnlyNotice url={item.url} /> : <ArticleBody html={item.contentHtml} language={item.feed.language} />}
            </ArticleView>
        </>
    );
}
