'use client';

// One article: title, byline, body and its end in the reading column, with the facts in a sticky 280px margin beside it
// on a wide container. A narrow one folds the margin away: the byline carries the facts as one line instead.

import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode, Ref } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { PageRule } from '@/components/ui/page-rule';
import { useNow } from '@/lib/hooks/use-now';
import { isWebUrl, siteHost } from '@/lib/web-url';
import { agoOf, formatDate, readerDayOptions, timeOf } from '../day-groups';
import { NoOriginalNote } from './article-row';

interface ArticleViewProps {
    // Focused after a step to a neighbour; tabIndex -1 keeps it out of the Tab order. Without one (a loading screen) the
    // title can't take focus.
    titleRef?: Ref<HTMLHeadingElement>;
    // h1 on the reader's page; lower where the view is shown inside another page (the design system).
    titleAs?: 'h1' | 'h2' | 'h3' | 'h4';
    // Above the title in the reading column (the reader's Back row), so it lines up with the text at every width.
    lead?: ReactNode;
    title: ReactNode;
    byline: ReactNode;
    facts?: ReactNode;
    end?: ReactNode;
    // After the article in the reading column, but no part of it (a guest's account offer).
    after?: ReactNode;
    children: ReactNode;
}

interface BylineProps {
    // null while the article loads: ghost bars in the same boxes.
    feed: { id: string; title: string; iconUrl: string | null } | null;
    // The feed's page, for its name's link: the name draws as loading until both are known.
    feedHref: Route | undefined;
    // The article's id: its feed sticker leans as it does in the list.
    itemId?: string;
    // The category's colour: the rule under the byline.
    color: string;
    author: string | null;
    // The facts' one-line form, shown under the byline only while the margin is folded away.
    facts?: ReactNode;
    // On Discover: a line under the feed's name, which then has a larger sticker, and Follow right after them.
    under?: ReactNode;
    beside?: ReactNode;
}

interface FactsProps {
    // The feed's date; without one, the first-seen time (`sortAt`) shows, named so.
    publishedAt: string | null;
    sortAt: string;
    updatedAt: string | null;
    // Null where the feed sent only an opening, or nothing to read: a time would promise the whole article.
    readingMinutes: number | null;
    // On Discover: on a narrow page the one line starts with the author, who has no room beside the feed's name and Follow.
    author?: string | null;
    // The margin's list, or one line under the byline (the fold).
    form?: 'list' | 'line';
}

interface EndProps {
    feedTitle: string;
    url: string | null;
    hasFullContent: boolean;
    // The end form of the neighbour window.
    children?: ReactNode;
    // Between the article's last line and that window (Follow, on Discover).
    afterLastLine?: ReactNode;
    // Its container, for whoever watches whether the end window is on screen.
    endRef?: (element: HTMLDivElement | null) => void;
}

// The reading column is the reader's measure at body size; the margin (--rail) grows with the viewport from 280px at
// 1440px to 440px at 2560px, then with the reader body's wide-screen factor (550px at 3840px).
const COLUMNS = 'grid-cols-[minmax(0,var(--measure))] @min-[55em]:grid-cols-[minmax(0,var(--measure))_var(--rail)] @min-[55em]:gap-x-12';

// As the list's sticker ghosts: soft bars, no shimmer; `ghost-bar` outlines them in forced colors.
const GHOST = 'ghost-bar rounded-tag bg-skeleton';

// The facts' line under the byline, one line kept before the times fill in; the loading screen's ghost takes it too.
// Without Updated even its longest form ("First seen Yesterday · September 30, 2026 at 12:00 PM · 999 min read") is
// about 31em of the container's text, so it fits any column from 36em; with Updated (~48em) a second line is kept.
export const FACTS_LINE = 'min-h-[1lh] text-meta';

// After the author: "· 3 weeks ago · 12 min read" and "· First seen 3 weeks ago · 12 min read", then both without a reading time.
const KEPT_FOR_TIMES = { published: '@max-[36em]:min-w-[min(14em,100%)]', firstSeen: '@max-[36em]:min-w-[min(19em,100%)]' };
const KEPT_FOR_DATE = { published: '@max-[36em]:min-w-[min(7em,100%)]', firstSeen: '@max-[36em]:min-w-[min(12em,100%)]' };

// The preview note drops its own rule when a feed's closing rule (an <hr> among the body's last two blocks, also inside
// a post wrapped in one <div>) is just above it. Written out whole: Tailwind only builds classes it finds as literals.
const AFTER_FEED_RULE =
    '[article:has(.article-body>hr:nth-last-child(-n+2),.article-body>:last-child>hr:nth-last-child(-n+2))_&]:border-t-0 [article:has(.article-body>hr:nth-last-child(-n+2),.article-body>:last-child>hr:nth-last-child(-n+2))_&]:pt-0';

// The reader's columns (the measure and the margin), shared with the docked bar, so its Back sits where the page's does.
export function ArticleView({ titleRef, titleAs: Title = 'h1', lead, title, byline, facts, end, after, children }: ArticleViewProps) {
    return (
        <>
            {/* Back and the trail sit at the frame's left edge, clear of the text column, where the docked bar keeps them. */}
            {lead && <div className="mb-8">{lead}</div>}
            <div className="reader-text @container [--rail:calc(clamp(280px,280px_+_(100vw_-_90rem)_*_0.142857,440px)*var(--type-wide))]">
                <div className={`grid justify-center gap-y-8 text-body ${COLUMNS}`}>
                    {/* The reader's Text tuner measures the margin right of this column, to open beside it (tuner-placement.ts). */}
                    <article data-reading-column className="min-w-0">
                        <Title ref={titleRef} tabIndex={titleRef ? -1 : undefined} dir="auto" className="type-headline wrap-anywhere">
                            {title}
                        </Title>
                        {byline}
                        {/* The part that fades in when the article lands after its skeleton, which already held the title and byline in place. */}
                        <div data-lands-part className="mt-8">
                            {children}
                        </div>
                        {end}
                    </article>
                    {/* The row under the article, in its column: the margin beside the article stays level with its title. */}
                    {after && <div className="min-w-0 @min-[55em]:row-start-2">{after}</div>}
                    {/* Level with the title, then sticky under the header and the docked bar (lg: 4rem + 3.5rem), 1.5rem below, so */}
                    {/* the bar's progress line and the facts' rule read as two layers, not a double underline. */}
                    {/* The reader's Text panel opens over this margin: its links step out of reach meanwhile, so focus never lands under it. */}
                    {facts && <aside aria-label="About this article" className="@container/margin hidden min-w-0 flex-col gap-8 self-start @min-[55em]:sticky @min-[55em]:top-[9rem] @min-[55em]:flex [html[data-tuner=panel]_&]:invisible">{facts}</aside>}
                </div>
            </div>
        </>
    );
}

// The feed (a link to its page, → as on list rows) and the author, then the rule in the colour of the list it was opened
// from (Lemon from All Items, else the category's). The site's domain is not shown: the feed's name is. The row keeps the
// height it had when it carried the article's ⋯ (now in the reader's bars), so a byline is always the same height.
export function ArticleViewByline({ feed, feedHref, itemId, color, author, facts, under, beside }: BylineProps) {
    const sticker = feed
        ? <FeedSticker feedId={feed.id} title={feed.title} size={under ? 'name' : 'byline'} iconUrl={feed.iconUrl} seed={itemId} />
        : <span aria-hidden="true" className={`${GHOST} size-6 flex-none`} />;
    const name = (
        <>
            {feed && feedHref ? (
                <Link
                    href={feedHref}
                    className="rounded-tag font-bold text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] hover:decoration-ink pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-3"
                >
                    {feed.title}
                    <Icon name="forward" size="inline" className="ml-1 inline align-[-0.125em]" />
                </Link>
            ) : (
                <span aria-hidden="true" className={`${GHOST} inline-block h-3 w-48 align-middle`} />
            )}
            {author && (
                <>
                    {' '}
                    <span data-author className={`inline-block max-w-full ${under ? '@max-[36em]:hidden' : ''}`}>
                        <span>· </span>
                        By <strong className="font-semibold">{author}</strong>
                    </span>
                </>
            )}
        </>
    );

    return (
        <>
            <div className={`mt-4 flex min-h-[42px] flex-wrap items-center text-ui pointer-coarse:min-h-11 ${under ? 'gap-x-3 gap-y-2.5' : 'gap-x-2.5 gap-y-1'}`}>
                {under ? (
                    // As wide as its words, so Follow stands right after them. They wrap in their own column to keep it there, down to
                    // 7rem beside the sticker (3.25rem with its gap); narrower than that, Follow goes to a line of its own.
                    <div className="mr-3 flex max-w-max min-w-0 flex-[1_1_10.25rem] items-center gap-3 leading-[1.3]">
                        {sticker}
                        <div className="min-w-0 wrap-break-word">
                            <p>{name}</p>
                            {under}
                        </div>
                    </div>
                ) : (
                    <>
                        {sticker}
                        <p className="min-w-0 flex-1 wrap-break-word">{name}</p>
                    </>
                )}
                {beside}
            </div>
            {/* From 55em the margin shows the facts; this line stays for a screen reader, so the date and reading time are
                heard under the byline, not after the whole article where the margin comes in the page. */}
            {facts && <div className="mt-2 @min-[55em]:sr-only">{facts}</div>}
            <div className="mt-5">
                <PageRule color={color} />
            </div>
        </>
    );
}

// Published, else First seen (how long ago, then the full date), Updated (only when the feed says so) and the reading time, under a
// 1.5px ink rule. Times are the reader's own, so they fill in after hydration, into lines kept for their longest form.
export function ArticleFacts({ publishedAt, sortAt, updatedAt, readingMinutes, author, form = 'list' }: FactsProps) {
    const now = useNow();
    const date = publishedAt ?? sortAt;
    // How long ago in words, then the full date: a weekday and clock label ("Fri 9:25 PM") would repeat the full date's time.
    const published = now && { label: agoOf(date, now, readerDayOptions()), full: timeOf(date, now, readerDayOptions()).full };
    const minutes = readingMinutes === null ? null : `${Math.max(1, readingMinutes)} min`;
    // A feed that stamps every item with its publish time as "updated" says nothing new: within a minute, no Updated.
    const showUpdated = updatedAt !== null && Math.abs(Date.parse(updatedAt) - Date.parse(date)) > 60_000;

    // One line: the whole of it shows at once after hydration, so the reading time never slides along. A phone-narrow
    // column keeps how long ago and the reading time; the full date and Updated join from 36em, and can wrap to two lines.
    // Each dot holds on to what follows it, so none is left alone at a line's end.
    if (form === 'line') {
        const kept = minutes ? KEPT_FOR_TIMES : KEPT_FOR_DATE;
        const facts = (
            <>
                {published && (
                    <time dateTime={date}>
                        {publishedAt ? '' : 'First seen '}
                        {published.label}
                        <span className="@max-[36em]:hidden">{` ·\u00a0${published.full}`}</span>
                    </time>
                )}
                {now && showUpdated && (
                    <span className="@max-[36em]:hidden">
                        {' ·\u00a0Updated '}
                        <time dateTime={updatedAt}>{formatDate(updatedAt, 'recent', now, readerDayOptions())}</time>
                    </span>
                )}
                {minutes && (
                    <>
                        {' '}
                        <span className="whitespace-nowrap">
                            · <Icon name="reading-time" size="inline" className="inline align-[-0.125em]" /> {minutes} read
                        </span>
                    </>
                )}
            </>
        );

        const line = `${FACTS_LINE} text-ink-2 ${showUpdated ? '@min-[36em]:min-h-[2lh]' : ''} ${published ? '' : 'invisible'}`;

        if (!author)
            return <p className={line}>{facts}</p>;

        return (
            <p className={`${line} overflow-x-clip`}>
                {/* Each half has the dot's room on its left, and what stands first in a line loses it to the clip: no dot there. */}
                <span className="block @max-[36em]:-ml-[0.52em]">
                    <span className="box-decoration-clone pl-[0.52em] @min-[36em]:hidden">By <strong className="font-semibold">{author}</strong> </span>
                    {/* The times come after hydration. Beside an author they keep the room of their longest form, so the line wraps from the
                        start if it will. */}
                    <span className={`@max-[36em]:relative @max-[36em]:inline-block @max-[36em]:pl-[0.52em] ${publishedAt ? kept.published : kept.firstSeen}`}>
                        <span className="absolute left-0 @min-[36em]:hidden">· </span>
                        {facts}
                    </span>
                </span>
            </p>
        );
    }

    return (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-2 border-t-[1.5px] border-rule pt-4 text-meta">
            <dt className="text-muted">{publishedAt ? 'Published' : 'First seen'}</dt>
            {/* How long ago, and the full date, which wraps to two lines in a narrow margin: the longest date ("September 30,
                2026 at 12:00 PM") fits one line from about 19em of margin, so a third line is kept only below 20em. */}
            <dd className="min-h-[3lh] font-medium @min-[20em]/margin:min-h-[2lh]">
                {published && (
                    <time dateTime={date}>
                        {published.label}
                        <span className="block font-normal text-ink-2">{keepTimeTogether(published.full)}</span>
                    </time>
                )}
            </dd>
            {showUpdated && (
                <>
                    <dt className="text-muted">Updated</dt>
                    <dd className="min-h-[1lh] font-medium">{now && <time dateTime={updatedAt}>{formatDate(updatedAt, 'recent', now, readerDayOptions())}</time>}</dd>
                </>
            )}
            {minutes && (
                <>
                    <dt className="text-muted">Reading time</dt>
                    <dd className="flex items-center gap-1.5 font-medium">
                        <Icon name="reading-time" size="inline" />
                        {minutes}
                    </dd>
                </>
            )}
        </dl>
    );
}

// "December 9, 2026 at 5:00 AM" breaks before "at", never leaving it at a line's end. Other locales' forms stay whole.
function keepTimeTogether(full: string) {
    const at = full.lastIndexOf(' at ');

    if (at < 0)
        return full;

    return (
        <>
            {full.slice(0, at)} <span className="whitespace-nowrap">{full.slice(at + 1)}</span>
        </>
    );
}

// In place of the body of an article whose feed sent nothing to read: where the article is and the way there. Only about
// this article: the same feed may send others whole.
export function LinkOnlyNotice({ url }: { url: string | null }) {
    const site = isWebUrl(url) ? siteHost(url) : null;

    if (!url || !site)
        return <NoOriginalNote />;

    return (
        <div>
            <h2 dir="auto" className="type-title font-bold wrap-anywhere">
                This Article Is on {site}
            </h2>
            <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClassName('primary', 'mt-4 max-w-full text-center wrap-anywhere')}>
                Read It There
                <Icon name="open-original" size="inline" />
                <span className="sr-only">(opens in new tab)</span>
            </a>
        </div>
    );
}

// A preview-only article ends with what the feed sends and the way to the rest; then the window (children).
export function ArticleEnd({ feedTitle, url, hasFullContent, children, afterLastLine, endRef }: EndProps) {
    const site = isWebUrl(url) ? siteHost(url) : null;

    return (
        <>
            {!hasFullContent && (
                <div className={`mt-8 border-t-[1.5px] border-rule pt-4.5 ${AFTER_FEED_RULE}`}>
                    <p className="text-ui">{feedTitle} only sends the start of this article.</p>
                    <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2">
                        {site && url && (
                            <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClassName('primary', 'max-w-full text-center wrap-anywhere', 'grow')}>
                                Read the Rest on {site}
                                <Icon name="open-original" size="inline" />
                                <span className="sr-only">(opens in new tab)</span>
                            </a>
                        )}
                    </div>
                </div>
            )}
            {afterLastLine}
            {children && (
                <div ref={endRef} className="mt-10 empty:hidden">
                    {children}
                </div>
            )}
        </>
    );
}
