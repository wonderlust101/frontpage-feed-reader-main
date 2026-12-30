// One article under a date heading. The title link stretches over the row and opens the reader (or the site of an item with
// nothing to read); the read dot, the byline's links and the row's menu sit above that click area and are their own targets.

import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import type { RowTime } from '../day-groups';
import { NewMark } from './new-mark';

// Where an article's title goes: the reader, or (an item with nothing to read) its site, in a new tab.
export type ArticleTarget = { kind: 'reader'; href: Route } | { kind: 'site'; href: string; site: string };

interface ArticleRowProps extends ArticleRowTextProps {
    time: RowTime;
    status?: ReactNode;
    actions?: ReactNode;
}

interface ArticleRowTextProps {
    item: ItemSummary;
    // Without a safe link to the original (`hasOriginal`) the row opens the reader and says so.
    target: ArticleTarget;
    hasOriginal: boolean;
    onOpen?: (event: MouseEvent<HTMLAnchorElement>) => void;
    children: ReactNode;
    // The time at the head of the byline line, on a mid-width row that has no time column (BylineTime), and the byline's
    // classes that hide it when that time is all it holds and the row is not mid-width.
    lead?: ReactNode;
    bylineClass?: string;
}

// Shared with the skeleton, so loading rows keep the real row's columns. Every density has the time: in its own column on a
// wide row, else on its own line above the title, where its right padding keeps it clear of the menu.
// From 34em to 48em the time leads the byline line instead, so the title keeps the width.
export const ROW_GRID = 'grid grid-cols-[minmax(0,1fr)] @min-[48em]:grid-cols-[9.5em_minmax(0,1fr)]';
// Mid-width, the time cell is read but not shown (out of the grid), and BylineTime shows it.
export const ROW_TIME_MID = '@min-[34em]:@max-[48em]:sr-only';
const ROW_TIME_INLINE = 'hidden @min-[34em]:@max-[48em]:inline-flex';
const ROW_BYLINE_TIME_ONLY = '[&:not(:has(>:not([data-lead])))]:@max-[34em]:hidden [&:not(:has(>:not([data-lead])))]:@min-[48em]:hidden';

export const ROW_TIME_CELL = 'px-5 pt-[calc(var(--density)*1.125rem)] @max-[34em]:min-h-10 @min-[34em]:border-r @min-[34em]:border-rule-soft @min-[34em]:px-4 @min-[34em]:pt-[calc(var(--density)*1.5rem)]';
// Every row keeps the menu's slot (its 2.75rem trigger, 1rem from the edge, 1rem gap), so rows line up. In rem, as the
// trigger is, so the time stays clear of it at large text too.
export const ROW_ACTIONS_CLEARANCE = '@max-[34em]:pr-[calc(2.75rem+2rem)]';

export const ROW_BODY_CELL = 'min-w-0 px-5 pt-1.5 pb-[calc(var(--density)*1.25rem)] @min-[34em]:px-6 @min-[34em]:py-[calc(var(--density)*1.375rem)]';
// The title, byline and summary share one width: 1.35 measures in the summary's font (set here, so em and ch follow it).
export const ROW_TEXT_COLUMN = 'max-w-[calc(var(--measure)*1.35)] text-meta';

// The row's focus ring, drawn while its title link has focus; shared with the reader's neighbour rows.
export const TITLE_FOCUS = 'has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:-outline-offset-[5px] has-[h3_a:focus-visible]:outline-(--color-focus) has-[h3_a:focus-visible]:shadow-[inset_0_0_0_5px_var(--color-focus-halo)]';

// The row itself, a List or a Media one; MediaRow adds its own focus scroll margins.
export const ROW_ITEM = `article-row group group/row relative border-b border-rule-soft transition-colors last:border-b-0 hover:bg-ground-2 ${TITLE_FOCUS}`;
// An article Load more focuses clears the header and the date heading.
export const ROW_ARTICLE = 'scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h))]';
// Above the title's row-wide click area, last in the row's Tab order: in the title's padding on a wide row, else at the end
// of the time line.
export const ROW_ACTIONS_SLOT = 'absolute top-0.5 right-4 z-10 flex @min-[34em]:top-4 @min-[34em]:right-5';

// Focus scrolled into view clears the shell header and the sticky date heading (WCAG 2.4.11): a link or the menu by its
// ring (0.5rem), a title by the whole row, whose ring it draws: the row's padding on a wide row, the time line on a stacked one.
const FOCUS_SCROLL_MARGIN =
    '[&_:is(a,button)]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+0.5rem)] [&_h3_a]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+max(2.5rem,var(--density)*1.125rem+1.75rem)+0.375rem)] @min-[34em]:[&_h3_a]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+var(--density)*1.375rem)]';

// A title link stretched over its whole row.
export const TITLE_LINK =
    "decoration-ink decoration-[3px]! underline-offset-4! hover:underline after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:shadow-none! focus-visible:outline-none!";

export function ArticleRow({ item, time, target, hasOriginal, onOpen, status, actions, children }: ArticleRowProps) {
    return (
        <li className={`${ROW_ITEM} ${FOCUS_SCROLL_MARGIN}`}>
            <article tabIndex={-1} className={`${ROW_GRID} ${ROW_ARTICLE}`}>
                <ArticleRowTime time={time} status={status} isUnread={!item.isRead} className={ROW_TIME_MID} />
                <ArticleRowText
                    item={item}
                    target={target}
                    hasOriginal={hasOriginal}
                    onOpen={onOpen}
                    lead={<BylineTime time={time} status={status} isUnread={!item.isRead} className={ROW_TIME_INLINE} />}
                    bylineClass={ROW_BYLINE_TIME_ONLY}
                >
                    {children}
                </ArticleRowText>
                {/* Inside the article, as a card's is, so moving by article reaches it; placed against the row (li). */}
                {actions && <span className={ROW_ACTIONS_SLOT}>{actions}</span>}
            </article>
        </li>
    );
}

interface DotAndTimeProps { time: RowTime; status?: ReactNode; isUnread?: boolean; className?: string }

// A row's time cell: its read dot (`status`) and time. On a wide row the dot and the time stay on one line; the dot never
// sits alone above its time. suppressHydrationWarning, here and on a day's name: browsers write a date in slightly other ways.
export function ArticleRowTime({ time, status, isUnread, className = '' }: DotAndTimeProps) {
    return (
        <span className={`${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE} @min-[34em]:whitespace-nowrap ${className}`}>
            <span data-tour={isUnread ? 'story-dot' : undefined} className="dot-and-time">
                {status}
                <time suppressHydrationWarning dateTime={time.dateTime} title={time.full} className="text-meta whitespace-nowrap text-muted @max-[34em]:whitespace-normal">
                    {time.label}
                </time>
            </span>
            {time.isNew && <NewMark drops="column" />}
        </span>
    );
}

// The read dot and time at the head of the byline line, where a mid-width row has no time column (`className` shows it
// only there). Unspoken: the time cell, kept for screen readers, says it.
export function BylineTime({ time, status, isUnread, className }: DotAndTimeProps) {
    return (
        <span data-lead data-tour={isUnread ? 'story-dot' : undefined} aria-hidden="true" title={time.full} className={`${className} items-center gap-2 font-normal whitespace-nowrap`}>
            {status}
            <span suppressHydrationWarning className="text-meta text-muted">
                {time.label}
                {time.isNew && <NewMark />}
            </span>
        </span>
    );
}

// A row's text cell: the title (the link to the reader, in h3), the byline (`children`) and the excerpt, beside the menu's corner.
export function ArticleRowText({ item, target, hasOriginal, onOpen, children, lead, bylineClass = '' }: ArticleRowTextProps) {
    const excerpt = articleExcerpt(item);

    return (
        <div className={ROW_BODY_CELL}>
            {/* The menu's corner on a wide row, as tall as its trigger (RowActions: 2.75rem, 2rem at lg+ with a mouse) and
                moved up from the cell's padding to the trigger's top-4. The title and byline (boxes that step around floats)
                narrow beside it only where they would reach the menu, so where the measure ends first they keep the summary's width.
                3.5rem: the trigger (44px on touch) and a gap, so titles don't wrap early at mid widths. */}
            <span className="type-title float-right mt-[calc(1rem-var(--density)*1.375rem)] hidden h-11 w-14 lg:h-8 pointer-coarse:h-11 @min-[34em]:block" />
            <div className={ROW_TEXT_COLUMN}>
                <ArticleRowTitle item={item} target={target} onOpen={onOpen} />
                {!hasOriginal && <NoOriginalNote className="mt-[calc(var(--density)*0.25rem)]" />}
                {/* One line of links; empty (a feed's own page) it drops with its margin. On touch, wrapped lines sit 45px apart so the
                links' hit areas never overlap. It catches clicks above the stretched title link, so a click in a gap opens nothing. */}
                <div data-byline className={`pointer-events-auto relative z-10 mt-[calc(var(--density)*0.5rem)] flex w-fit max-w-full flex-wrap items-start gap-x-4 gap-y-1 pointer-coarse:gap-y-[calc(45px-1lh)] font-medium empty:hidden ${bylineClass}`}>
                    {lead}
                    {children}
                </div>
                {/* Under a one-line title with no byline (a feed's page) the summary drops below the menu's corner rather than narrow. */}
                {excerpt && (
                    <p dir="auto" lang={item.feed.language ?? undefined} className="mt-[calc(var(--density)*0.625rem)] line-clamp-2 clear-right text-meta leading-[1.55] wrap-break-word text-ink-2 in-data-[density=compact]:hidden">
                        {excerpt}
                    </p>
                )}
            </div>
        </div>
    );
}

// An article's title: the link to the reader or the site, in h3, stretched over its row or card. Read titles drop to regular
// weight in ink-2; a hidden semibold copy holds the title's height, so nothing grows or shrinks when it changes. Its lines
// fill the width its summary uses (pretty, not the headings' balance), with no word left alone on the last.
export function ArticleRowTitle({ item, target, onOpen }: Pick<ArticleRowTextProps, 'item' | 'target' | 'onOpen'>) {
    // Its one column may shrink below a long word, so the title wraps at large text rather than clip.
    const className = `${TITLE_LINK} grid grid-cols-[minmax(0,1fr)]`;
    const title = target.kind === 'site' ? <TitleWithSiteIcon title={item.title} /> : item.title;
    // On the title alone: the words around it are ours, in the page's English.
    const lang = item.feed.language ?? undefined;
    const text = (
        <>
            {!item.isRead && <span className="sr-only">Unread, </span>}
            <span lang={lang} className="col-start-1 row-start-1">{title}</span>
            <span lang={lang} aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                {title}
            </span>
        </>
    );

    return (
        <h3 dir="auto" className={`type-title text-pretty wrap-break-word transition-colors duration-200 motion-reduce:transition-none ${item.isRead ? 'font-normal text-ink-2' : 'font-semibold'}`}>
            {target.kind === 'site' ? (
                // A middle click opens the tab too, but fires auxclick, not click.
                <a href={target.href} target="_blank" rel="noopener noreferrer" onClick={onOpen} onAuxClick={onOpen} className={className}>
                    {text}
                    <span className="sr-only"> (opens {target.site} in a new tab)</span>
                </a>
            ) : (
                <Link href={target.href} onClick={onOpen} className={className}>
                    {text}
                </Link>
            )}
        </h3>
    );
}

// The title with the external-link icon after it. A word joiner keeps the icon on the title's last line without splitting
// the text, so a long last word (a bare web address) still wraps, and the title shapes and hydrates as one run.
function TitleWithSiteIcon({ title }: { title: string }) {
    return (
        <>
            {title.trimEnd()}
            <span aria-hidden="true" className="whitespace-nowrap select-none">
                {'\u2060'}
                <Icon name="open-original" size="inline" className="ms-[0.2em] inline size-[0.8em] align-baseline" />
            </span>
        </>
    );
}

// Under the title of an article whose unsafe address leaves its menu no Open original or Copy link.
export function NoOriginalNote({ className = '' }: { className?: string }) {
    return <p className={`text-meta text-muted ${className}`}>No link to the original</p>;
}

// Japanese, Chinese, Thai and their neighbours, which put no spaces between words.
const UNSPACED = /[\p{sc=Hani}\p{sc=Hira}\p{sc=Kana}\p{sc=Thai}\p{sc=Laoo}\p{sc=Khmr}\p{sc=Mymr}]/u;
// Shorter than this there is a label too, as on Discover (discover/story.ts).
const LEAST_UNSPACED = 12;

// The article's summary, or null when it has none, only repeats the title, or is a link's label rather than a summary
// (Hacker News sends "Comments"): under three words says nothing a row needs.
export function articleExcerpt(item: ItemSummary): string | null {
    const excerpt = item.summary.trim();
    const isLabel = excerpt.split(/\s+/).length < 3 && !(UNSPACED.test(excerpt) && excerpt.length >= LEAST_UNSPACED);

    return excerpt !== '' && !isLabel && excerpt.toLowerCase() !== item.title.trim().toLowerCase() ? excerpt : null;
}
