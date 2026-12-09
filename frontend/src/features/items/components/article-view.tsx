'use client';

// One article: title, byline, body and its end in the reading column, with the facts in a 280px margin beside it on a
// wide container (under it on a narrow one). The page fills the slots; nothing here reads the reader's data.

import Link from 'next/link';
import type { ReactNode, Ref } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { FeedTile, feedInitial } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { PageRule } from '@/components/ui/page-rule';
import { Postmark } from '@/components/ui/postmark';
import { useNow } from '@/lib/hooks/use-now';
import { readerFeedHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import { formatDate, readerDayOptions, timeOf } from '../day-groups';

interface ArticleViewProps {
    // Focused after a step to a neighbour; tabIndex -1 keeps it out of the Tab order. Without one (a loading screen) the
    // title can't take focus.
    titleRef?: Ref<HTMLHeadingElement>;
    // h1 on the reader's page; lower where the view is shown inside another page (the design system).
    titleAs?: 'h1' | 'h2' | 'h3' | 'h4';
    title: ReactNode;
    byline: ReactNode;
    facts?: ReactNode;
    end?: ReactNode;
    children: ReactNode;
}

interface BylineProps {
    feed: { id: string; title: string; iconUrl: string | null };
    // The category's colour: the feed tile without an icon and the rule under the byline.
    color: string;
    author: string | null;
    url: string | null;
}

interface FactsProps {
    // The feed's date; without one, the first-seen time (`sortAt`) shows, named so.
    publishedAt: string | null;
    sortAt: string;
    updatedAt: string | null;
    readingMinutes: number;
}

interface EndProps {
    feedTitle: string;
    url: string | null;
    hasFullContent: boolean;
    // The end form of the neighbour window.
    children?: ReactNode;
}

// The reading column is the reader's measure at body size; the margin is 280px.
const COLUMNS = '@min-[62em]:grid-cols-[minmax(0,var(--measure))_280px] @min-[62em]:gap-x-12';

export function ArticleView({ titleRef, titleAs: Title = 'h1', title, byline, facts, end, children }: ArticleViewProps) {
    return (
        <div className="@container">
            <div className={`grid justify-center gap-y-10 text-body ${COLUMNS}`}>
                <article className="min-w-0">
                    <Title ref={titleRef} tabIndex={titleRef ? -1 : undefined} dir="auto" className="type-headline wrap-anywhere">
                        {title}
                    </Title>
                    {byline}
                    <div className="mt-8">{children}</div>
                    {end}
                </article>
                {facts && <aside className="flex min-w-0 flex-col gap-8 @min-[62em]:pt-2">{facts}</aside>}
            </div>
        </div>
    );
}

// The feed (a link to its page, → as on list rows) and the author, the Postmark at the end, then the rule in the
// category's colour. The site's domain is not shown: the feed's name is.
export function ArticleViewByline({ feed, color, author, url }: BylineProps) {
    return (
        <>
            <div className="mt-4 flex items-center gap-2.5 text-ui">
                <FeedTile initial={feedInitial(feed.title)} color={color} size="md" iconUrl={feed.iconUrl} loading="eager" />
                <p className="min-w-0 flex-1 wrap-break-word">
                    <Link href={readerFeedHref(feed.id)} className="rounded-tag font-bold text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] hover:decoration-ink">
                        {feed.title}
                        <Icon name="forward" size="inline" className="ml-1 inline align-[-0.125em]" />
                    </Link>
                    {author && (
                        <>
                            {' · By '}
                            <strong className="font-semibold">{author}</strong>
                        </>
                    )}
                </p>
                {isWebUrl(url) && <Postmark href={url} reveal="always" />}
            </div>
            <div className="mt-5">
                <PageRule color={color} />
            </div>
        </>
    );
}

// Published, else First seen (how long ago, then the full date), Updated (only when the feed says so) and the reading time, under a
// 1.5px ink rule. Times are the reader's own, so they fill in after hydration; their lines are kept meanwhile.
export function ArticleFacts({ publishedAt, sortAt, updatedAt, readingMinutes }: FactsProps) {
    const now = useNow();
    const date = publishedAt ?? sortAt;
    const published = now && timeOf(date, now, readerDayOptions());

    return (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-2 border-t-[1.5px] border-rule pt-4 text-meta">
            <dt className="text-muted">{publishedAt ? 'Published' : 'First seen'}</dt>
            <dd className="min-h-[2lh] font-medium">
                {published && (
                    <time dateTime={date}>
                        {published.label}
                        <span className="block font-normal text-ink-2">{published.full}</span>
                    </time>
                )}
            </dd>
            {updatedAt && (
                <>
                    <dt className="text-muted">Updated</dt>
                    <dd className="min-h-[1lh] font-medium">{now && <time dateTime={updatedAt}>{formatDate(updatedAt, 'recent', now, readerDayOptions())}</time>}</dd>
                </>
            )}
            <dt className="text-muted">Length</dt>
            <dd className="flex items-center gap-1.5 font-medium">
                <Icon name="reading-time" size="inline" />
                {Math.max(1, readingMinutes)} min read
            </dd>
        </dl>
    );
}

// A preview-only article ends with what the feed sends and the way to the rest; then the window (children).
export function ArticleEnd({ feedTitle, url, hasFullContent, children }: EndProps) {
    const site = isWebUrl(url) ? URL.parse(url)?.hostname.replace(/^www\./, '') : undefined;

    return (
        <>
            {!hasFullContent && (
                <div className="mt-8 border-t-[1.5px] border-rule pt-4.5">
                    <p className="text-ui">{feedTitle} only sends the opening of this article.</p>
                    {site && url && (
                        <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClassName('primary', 'mt-3.5')}>
                            Read the rest on {site}
                            <Icon name="open-original" size="inline" />
                            <span className="sr-only">(opens in new tab)</span>
                        </a>
                    )}
                </div>
            )}
            {children && <div className="mt-10 empty:hidden">{children}</div>}
        </>
    );
}
