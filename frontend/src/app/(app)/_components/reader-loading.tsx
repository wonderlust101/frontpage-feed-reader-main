'use client';

// While an article loads: its real title and feed when a cached article lists it as a neighbour ("title first"), else
// ghosts, with ghost bars for the body and facts. The title can't take focus: it is about to be replaced.

import type { ItemResponse } from '@frontpage/shared';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ArticleView, ArticleViewByline, FACTS_LINE } from '@/features/items/components/article-view';
import type { ItemScope } from '@/features/items/items-query';
import { RULE_PENDING } from '@/components/ui/page-rule';
import { NO_FIELD } from '@/features/categories/fields';
import { ITEM_KEY } from '@/lib/query/keys';
import { useCategory, usePathScope } from '../_hooks/use-reader-list';
import { ReaderBackRow } from './reader-back-row';
import { useLibrarySource } from '../_lib/library-source';

// As the list's sticker ghosts: soft bars, no shimmer; `ghost-bar` outlines them in forced colors.
const BAR = 'ghost-bar block rounded-tag bg-skeleton';
const BODY_LINES = ['w-full', 'w-11/12', 'w-full', 'w-3/5'];

// While no cached list has the address's slug (the lists failed to load), Back leads to All Items.
const ALL_ITEMS = { kind: 'all' } as const;

// The article as a cached article lists it among its neighbours, when one does: its title and feed before its own read.
function cachedNeighbour(client: QueryClient, shortId: string) {
    return client
        .getQueriesData<ItemResponse>({ queryKey: ITEM_KEY })
        .flatMap(([, data]) => (data ? [data.newer, data.older] : []))
        .find((neighbour) => neighbour?.shortId === shortId);
}

// `scope`: the list, once known; on an article route's first paint the address names it, through the cached lists.
// `note`: the page's own, over the article, which keeps its place here.
export function ReaderLoading({ scope: known, shortId, note }: { scope?: ItemScope; shortId: string; note?: ReactNode }) {
    const fromPath = usePathScope(usePathname());
    const scope = known ?? fromPath ?? ALL_ITEMS;
    const source = useLibrarySource();
    const client = useQueryClient();
    const preview = cachedNeighbour(client, shortId);
    const { data: subscriptions } = useQuery(source.subscriptions);
    const feedCategoryId = preview ? subscriptions?.subscriptions.find((entry) => entry.feedId === preview.feed.id)?.categoryId : undefined;
    const category = useCategory(feedCategoryId);

    return (
        <>
            {/* data-skeleton: the page fades the loaded article's body in as it takes this one's place (app/(app)/template.tsx). */}
            <span role="status" data-skeleton className="sr-only">
                Loading article
            </span>
            <ArticleView
                lead={(
                    <>
                        <ReaderBackRow scope={scope} shortId={shortId} categoryId={feedCategoryId} />
                        {note}
                    </>
                )}
                title={
                    preview?.title ?? (
                        <>
                            {/* The status above already says it loads; the heading still needs a name. */}
                            <span className="sr-only">Article</span>
                            {/* A block a line tall: a bar's own margins would collapse through the heading. */}
                            <span aria-hidden="true" className="flex h-[1lh] items-center">
                                <span className={`${BAR} h-[0.6lh] w-3/4`} />
                            </span>
                        </>
                    )
                }
                // The loaded byline's boxes, the facts' line included, so nothing moves.
                byline={
                    <ArticleViewByline
                        feed={preview?.feed ?? null}
                        feedHref={preview ? source.places.feed(preview.feed.slug) : undefined}
                        color={scope.kind === 'all' ? 'var(--color-field-lemon)' : (category?.color ?? (feedCategoryId === null ? NO_FIELD.color : RULE_PENDING))}
                        author={null}
                        facts={
                            <span aria-hidden="true" className={`block ${FACTS_LINE}`}>
                                <span className="flex h-[1lh] items-center">
                                    <span className={`${BAR} h-3 w-3/5`} />
                                </span>
                            </span>
                        }
                    />
                }
                facts={
                    <div aria-hidden="true" className="flex flex-col gap-3 border-t-[1.5px] border-rule pt-4">
                        <span className={`${BAR} h-3 w-3/5`} />
                        <span className={`${BAR} h-3 w-4/5`} />
                        <span className={`${BAR} h-3 w-1/2`} />
                    </div>
                }
            >
                <div aria-hidden="true" className="flex flex-col gap-4">
                    {BODY_LINES.map((width, index) => (
                        <span key={index} className={`${BAR} h-3.5 ${width}`} />
                    ))}
                </div>
            </ArticleView>
        </>
    );
}
