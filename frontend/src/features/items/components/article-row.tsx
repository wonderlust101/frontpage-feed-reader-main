// One article in a day folder. The title link stretches over the row and opens the reader; the read dot (`status`), the
// byline's links, the row's menu (`actions`) and the Postmark sit above that click area and are their own targets.

import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';
import { Postmark } from '@/components/ui/postmark';
import type { RowTime } from '../day-groups';

interface ArticleRowProps {
    item: ItemSummary;
    time: RowTime;
    // Every row opens the reader; `originalHref` is null without a safe link to the original, and then there's no Postmark.
    readerHref: Route;
    originalHref: string | null;
    onOpen?: (event: MouseEvent<HTMLAnchorElement>) => void;
    // Opening the original from the Postmark.
    onOpenOriginal?: () => void;
    status?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
}

// Shared with the skeleton, so loading rows keep the real row's columns. Every density has the time: in its own column on a
// wide row, else on its own line above the title, where its right padding keeps it clear of the Postmark.
export const ROW_GRID = 'grid grid-cols-[minmax(0,1fr)] @min-[34em]:grid-cols-[9.5em_minmax(0,1fr)]';
export const ROW_TIME_CELL = 'px-5 pt-[calc(var(--density)*1.125rem)] @max-[34em]:min-h-10 @min-[34em]:border-r @min-[34em]:border-rule-soft @min-[34em]:px-4 @min-[34em]:pt-[calc(var(--density)*1.5rem)]';
// Every row keeps the Postmark's slot (44px on touch, 1rem from the edge, 1rem gap), so rows with and without one line up.
// The box is px, not rem, so large text leaves the time room even in a 290px folder.
export const ROW_POSTMARK_CLEARANCE = '@max-[34em]:pr-[calc(44px+2rem)]';
// The same with the row's menu (44px and a 4px gap) beside the Postmark.
const ROW_ACTIONS_CLEARANCE = '@max-[34em]:pr-[calc(88px+2.25rem)]';

export const ROW_BODY_CELL = 'min-w-0 px-5 pt-1.5 pb-[calc(var(--density)*1.25rem)] @min-[34em]:px-6 @min-[34em]:py-[calc(var(--density)*1.375rem)]';
// From 60em a row with a byline gives it its own column; a feed's own page has none, so it keeps the stack. The width sits on
// the row.
export const ROW_BYLINE_COLUMN = '@min-[60em]:has-[[data-byline]:not(:empty)]:[--byline-col:15rem]';
export const ROW_BODY_GRID = '@min-[60em]:has-[[data-byline]:not(:empty)]:grid @min-[60em]:has-[[data-byline]:not(:empty)]:[grid-template-columns:minmax(0,1fr)_var(--byline-col)] @min-[60em]:has-[[data-byline]:not(:empty)]:[grid-template-rows:auto_auto_1fr] @min-[60em]:has-[[data-byline]:not(:empty)]:gap-x-6';
export const ROW_BYLINE_PLACE = '@min-[60em]:col-start-2 @min-[60em]:row-start-1 @min-[60em]:row-span-3 @min-[60em]:self-start @min-[60em]:mt-0';

// The byline keeps clear of the Postmark (and the menu beside it): in wide compact, and from 60em at its column's end.
const BYLINE_POSTMARK_CLEARANCE = '@min-[34em]:in-data-[density=compact]:pr-[calc(3rem+3em)] @min-[60em]:pr-[calc(42px+0.75rem)] @min-[60em]:in-data-[density=compact]:pr-[calc(42px+0.75rem)]';
const BYLINE_ACTIONS_CLEARANCE = '@min-[34em]:in-data-[density=compact]:pr-[calc(3rem+3em+48px)] @min-[60em]:pr-[calc(90px+0.75rem)] @min-[60em]:in-data-[density=compact]:pr-[calc(90px+0.75rem)]';

// The row's focus ring, drawn while its title link has focus; shared with the reader's neighbour rows.
export const TITLE_FOCUS = 'has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:-outline-offset-[5px] has-[h3_a:focus-visible]:outline-(--color-focus) has-[h3_a:focus-visible]:shadow-[inset_0_0_0_5px_var(--color-focus-halo)]';

// A title link stretched over its whole row.
export const TITLE_LINK =
    "decoration-ink decoration-[3px]! underline-offset-4! [@media(hover:hover)]:group-has-[h3_a:hover]:underline after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:shadow-none! focus-visible:outline-none!";

export function ArticleRow({ item, time, readerHref, originalHref, onOpen, onOpenOriginal, status, actions, children }: ArticleRowProps) {
    const excerpt = item.summary.trim();
    const showsExcerpt = excerpt !== '' && excerpt.toLowerCase() !== item.title.trim().toLowerCase();

    return (
        <li className={`article-row group group/row relative ${ROW_BYLINE_COLUMN} border-b border-rule-soft transition-colors last:border-b-0 hover:bg-ground-2 ${TITLE_FOCUS}`}>
            <article tabIndex={-1} className={`${ROW_GRID} scroll-mt-16 [&_a]:scroll-mt-16`}>
                {/* On a wide row the dot and the time stay on one line; the dot never sits alone above its time. */}
                <span className={`${ROW_TIME_CELL} ${actions ? ROW_ACTIONS_CLEARANCE : ROW_POSTMARK_CLEARANCE} @min-[34em]:whitespace-nowrap`}>
                    {status}
                    <time dateTime={time.dateTime} title={time.full} className="text-meta whitespace-nowrap text-muted tabular-nums @max-[34em]:whitespace-normal">
                        {time.label}
                    </time>
                </span>
                <div className={`${ROW_BODY_CELL} ${ROW_BODY_GRID}`}>
                    {/* Read titles drop to regular weight in ink-2; a hidden semibold copy holds the title's height, so a row
                        never grows or shrinks when it changes. */}
                    <h3 dir="auto" className={`col-start-1 type-title wrap-break-word transition-[color,font-weight] duration-200 motion-reduce:transition-none ${actions ? '@min-[34em]:pr-[calc(5em+48px)]' : '@min-[34em]:pr-[5em]'} ${item.isRead ? 'font-normal text-ink-2' : 'font-semibold'}`}>
                        <Link
                            href={readerHref}
                            onClick={onOpen}
                            className={`${TITLE_LINK} grid`}
                        >
                            {!item.isRead && <span className="sr-only">Unread, </span>}
                            <span className="col-start-1 row-start-1">{item.title}</span>
                            <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                                {item.title}
                            </span>
                        </Link>
                    </h3>
                    {!originalHref && <p className="col-start-1 mt-[calc(var(--density)*0.25rem)] text-meta text-muted">No link to the original</p>}
                    {/* The feed line, then the category line, sized to them; empty (a feed's own page) it drops with its margin. Taps
                        pass through it to the title link, except on its links. It keeps clear of the Postmark: in wide compact, and
                        from 60em at its column's end. */}
                    <div data-byline className={`pointer-events-none relative z-10 mt-[calc(var(--density)*0.5rem)] flex w-fit max-w-full flex-col items-start gap-y-1 text-meta font-medium empty:hidden ${ROW_BYLINE_PLACE} ${actions ? BYLINE_ACTIONS_CLEARANCE : BYLINE_POSTMARK_CLEARANCE}`}>
                        {children}
                    </div>
                    {showsExcerpt && (
                        <p dir="auto" className="col-start-1 mt-[calc(var(--density)*0.625rem)] line-clamp-2 max-w-measure text-meta leading-[1.55] wrap-break-word text-ink-2 in-data-[density=compact]:hidden">
                            {excerpt}
                        </p>
                    )}
                </div>
            </article>
            {originalHref && (
                // Above the title's row-wide click area, last in the row's Tab order; the only way to the original, so shown at
                // every width. Its slot is the title's padding (the byline column's end from 60em) or, stacked, the time row:
                // there the 44px link ends where the title starts, and on touch its 28px stamp is nudged to the time line's centre.
                <span className="absolute top-0.5 right-4 z-10 flex items-center gap-1 @min-[34em]:top-4 @min-[34em]:right-5 @max-[34em]:pointer-coarse:[&_svg]:translate-y-1">
                    {actions}
                    <Postmark href={originalHref} reveal="row" onOpen={onOpenOriginal} />
                </span>
            )}
            {!originalHref && actions && <span className="absolute top-0.5 right-4 z-10 flex @min-[34em]:top-4 @min-[34em]:right-5">{actions}</span>}
        </li>
    );
}
