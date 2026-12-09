'use client';

// One article read in its list: from the cache, else the server's read (which then seeds it), with Back, the facts, the
// neighbour window and the overlay bars. A step to a neighbour mounts a new page, which takes focus at the top (FR-14).

import type { ItemResponse } from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArticleEnd, ArticleFacts, ArticleView, ArticleViewByline } from '@/features/items/components/article-view';
import { RULE_PENDING } from '@/components/ui/page-rule';
import { NO_FIELD } from '@/features/categories/fields';
import { totalFor } from '@/features/items/item-counts';
import { itemCountsQuery, itemQuery, type ItemScope } from '@/features/items/items-query';
import { RequestError } from '@/lib/api/browser';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { useCategory, useReaderList } from '../_hooks/use-reader-list';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { ArticleBody } from './article-body';
import { NeighbourWindow } from './neighbour-window';
import { ReaderBackLink, ReaderBackRow } from './reader-back-row';
import { ReaderBars } from './reader-bars';
import { ReaderGone } from './reader-gone';
import { ReaderLoading } from './reader-loading';

interface ReaderPageProps {
    scope: ItemScope;
    itemId: string;
    // The server's read; null when the article (or the list) isn't the reader's.
    response: Promise<ItemResponse | null>;
}

export function ReaderPage({ scope, itemId, response }: ReaderPageProps) {
    const client = useQueryClient();
    // A revisit draws from the cache at once and never waits for the server's copy; use() may sit in a condition.
    const cached = client.getQueryData(itemQuery(scope, itemId).queryKey);
    const first = cached ? null : use(response);
    const goneOnServer = !cached && first === null;
    const query = useQuery({ ...itemQuery(scope, itemId, first), enabled: !goneOnServer });
    const { data: counts } = useQuery(itemCountsQuery);
    const list = useReaderList(scope);
    const category = useCategory(query.data?.item.feed.categoryId);
    const readerNav = useReaderNavStore();
    const titleRef = useRef<HTMLHeadingElement>(null);
    const listHref = readerListHref(scope);
    // A callback ref through state: the article (and its end window) mounts after the loading state, and an effect on a
    // ref object would never see it arrive. While the end window shows, the margin window's neighbours step back.
    const [endWindow, setEndWindow] = useState<HTMLDivElement | null>(null);
    const [endInView, setEndInView] = useState(false);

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

        if (nav.steppedTo === itemId) {
            nav.setSteppedTo(null);
            window.scrollTo(0, 0);
            titleRef.current?.focus();

            if (from?.href === listHref)
                nav.setOpenedFrom({ href: listHref, itemId });
        } else {
            nav.setSteppedTo(null);

            if (from?.href !== listHref || from.itemId !== itemId)
                nav.setOpenedFrom(null);
        }
    }, [readerNav, itemId, listHref]);

    // The browser's read answers 404 when the article went meanwhile (a reload after unsubscribing, say).
    if (goneOnServer || (query.error instanceof RequestError && query.error.failure.status === 404))
        return <ReaderGone scope={scope} itemId={itemId} />;

    if (!query.data) {
        if (query.isError)
            throw query.error;

        return <ReaderLoading scope={scope} itemId={itemId} />;
    }

    const { item, newer, older } = query.data;
    const hrefFor = (id: string) => readerArticleHref(scope, id);
    const onStep = (id: string) => readerNav.getState().setSteppedTo(id);
    const facts = (form: 'list' | 'line') => (
        <ArticleFacts publishedAt={item.publishedAt} sortAt={item.sortAt} updatedAt={item.updatedAt} readingMinutes={item.readingMinutes} form={form} />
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
            fadeNeighbours={form === 'margin' && endWindow !== null && endInView}
            onStep={onStep}
        />
    );

    return (
        <>
            <ReaderBars
                titleRef={titleRef}
                backRow={<ReaderBackRow scope={scope} itemId={itemId} categoryId={item.feed.categoryId} inBar />}
                back={<ReaderBackLink scope={scope} itemId={itemId} className="min-h-11 min-w-11 rounded-control px-2.5 hover:bg-ink/6" />}
                title={item.title}
                readingMinutes={item.readingMinutes}
                newer={newer}
                older={older}
                hrefFor={hrefFor}
                onStep={onStep}
            />
            <ArticleView
                titleRef={titleRef}
                lead={<ReaderBackRow scope={scope} itemId={itemId} categoryId={item.feed.categoryId} />}
                title={item.title}
                byline={<ArticleViewByline feed={item.feed} color={category?.color ?? (item.feed.categoryId === null ? NO_FIELD.color : RULE_PENDING)} author={item.author} url={item.url} facts={facts('line')} />}
                facts={
                    <>
                        {facts('list')}
                        {neighbours('margin')}
                    </>
                }
                end={
                    <ArticleEnd feedTitle={item.feed.title} url={item.url} hasFullContent={item.hasFullContent} endRef={setEndWindow}>
                        {neighbours('end')}
                    </ArticleEnd>
                }
            >
                <ArticleBody html={item.contentHtml} />
            </ArticleView>
        </>
    );
}
