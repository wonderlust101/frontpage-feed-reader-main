// One article in a day folder. The title link stretches over the row and opens the original in a new tab; the byline
// (children) sits above that link but lets taps through, so only its links (the category) are their own click.

import type { ItemSummary } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { isWebUrl } from '@/lib/web-url';
import type { RowTime } from '../day-groups';

interface ArticleRowProps {
    item: ItemSummary;
    time: RowTime;
    children: ReactNode;
}

// Shared with the skeleton, so loading rows keep the real row's columns. Every density has the time: in its own column on a
// wide row, else on its own line above the title, where its right padding keeps it clear of the focused "Open" sticker.
export const ROW_GRID = 'grid grid-cols-[minmax(0,1fr)] @min-[34em]:grid-cols-[9.5em_minmax(0,1fr)]';
export const ROW_TIME_CELL = 'px-5 pt-[calc(var(--density)*1.125rem)] @max-[34em]:min-h-10 @min-[34em]:border-r @min-[34em]:border-rule-soft @min-[34em]:px-4 @min-[34em]:pt-[calc(var(--density)*1.5rem)]';
// Only a row that opens somewhere has the "Open" sticker to clear.
export const ROW_STICKER_CLEARANCE = '@max-[34em]:pr-[calc(4rem+3em)] @max-[11em]:pr-5';
export const ROW_BODY_CELL = 'min-w-0 px-5 pt-1.5 pb-[calc(var(--density)*1.25rem)] @min-[34em]:px-6 @min-[34em]:py-[calc(var(--density)*1.375rem)]';
// From 60em a row with a byline gives it its own column; a feed's own page has none, so it keeps the stack. The width sits on
// the row, where the sticker reads it too.
export const ROW_BYLINE_COLUMN = '@min-[60em]:has-[[data-byline]:not(:empty)]:[--byline-col:15rem]';
export const ROW_BODY_GRID = '@min-[60em]:has-[[data-byline]:not(:empty)]:grid @min-[60em]:has-[[data-byline]:not(:empty)]:[grid-template-columns:minmax(0,1fr)_var(--byline-col)] @min-[60em]:has-[[data-byline]:not(:empty)]:[grid-template-rows:auto_auto_1fr] @min-[60em]:has-[[data-byline]:not(:empty)]:gap-x-6';
export const ROW_BYLINE_PLACE = '@min-[60em]:col-start-2 @min-[60em]:row-start-1 @min-[60em]:row-span-3 @min-[60em]:self-start @min-[60em]:mt-0';

const TITLE_FOCUS = 'has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:-outline-offset-[5px] has-[h3_a:focus-visible]:outline-(--color-focus) has-[h3_a:focus-visible]:shadow-[inset_0_0_0_5px_var(--color-focus-halo)]';

export function ArticleRow({ item, time, children }: ArticleRowProps) {
    // Old rows may hold a javascript: or data: address from before ingest checked it.
    const href = isWebUrl(item.url) ? item.url : null;
    const excerpt = item.summary.trim();
    const showsExcerpt = excerpt !== '' && excerpt.toLowerCase() !== item.title.trim().toLowerCase();
    // Where the "Open" sticker can't show (touch has no hover; a tiny folder has no room), the time says the row opens elsewhere.
    const opensElsewhere = href && <Icon name="open-original" size="inline" className="ml-1 hidden align-[-0.125em] pointer-coarse:inline @max-[11em]:inline" />;

    return (
        <li className={`article-row group relative ${ROW_BYLINE_COLUMN} border-b border-rule-soft transition-colors last:border-b-0 ${href ? `hover:bg-ground-2 ${TITLE_FOCUS}` : ''}`}>
            <article tabIndex={-1} className={`${ROW_GRID} scroll-mt-16 [&_a]:scroll-mt-16`}>
                <span className={href ? `${ROW_TIME_CELL} ${ROW_STICKER_CLEARANCE}` : ROW_TIME_CELL}>
                    <time dateTime={time.dateTime} title={time.full} className="text-meta whitespace-nowrap text-muted tabular-nums @max-[34em]:whitespace-normal">
                        {time.label}
                        {opensElsewhere}
                    </time>
                </span>
                <div className={`${ROW_BODY_CELL} ${ROW_BODY_GRID}`}>
                    <h3 dir="auto" className={`col-start-1 type-title font-semibold wrap-break-word ${href ? '@min-[34em]:pr-[5em] @max-[11em]:pr-0' : 'text-ink-2'}`}>
                        {href ? (
                            <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="decoration-ink decoration-[3px]! underline-offset-4! [@media(hover:hover)]:group-has-[h3_a:hover]:underline after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:shadow-none! focus-visible:outline-none!"
                            >
                                {item.title}
                                <span className="sr-only"> (opens in new tab)</span>
                            </a>
                        ) : (
                            item.title
                        )}
                    </h3>
                    {!href && <p className="col-start-1 mt-[calc(var(--density)*0.25rem)] text-meta text-muted">No link to the original</p>}
                    {/* The feed line, then the category line, sized to them; empty (a feed's own page) it drops with its margin. Taps
                        pass through it to the title link, except on the category link. Wide compact pads it clear of the sticker,
                        until 60em gives it a column of its own. */}
                    <div data-byline className={`pointer-events-none relative z-10 mt-[calc(var(--density)*0.5rem)] flex w-fit max-w-full flex-col items-start gap-y-1 text-meta font-medium empty:hidden ${ROW_BYLINE_PLACE} ${href ? '@min-[34em]:in-data-[density=compact]:pr-[calc(3rem+3em)] @min-[60em]:in-data-[density=compact]:pr-0' : ''}`}>
                        {children}
                    </div>
                    {showsExcerpt && (
                        <p dir="auto" className={`col-start-1 mt-[calc(var(--density)*0.625rem)] max-w-measure text-meta leading-[1.55] wrap-break-word text-ink-2 in-data-[density=compact]:hidden ${href ? 'line-clamp-2' : ''}`}>
                            {excerpt}
                        </p>
                    )}
                </div>
            </article>
            {href && (
                // Decoration: the link's name already says it opens a new tab. Its space is the title's padding (left of a byline column),
                // or stacked, the time row; under 11em (320px at 32px text) neither has room, so it drops and the focus ring and underline remain.
                <span
                    aria-hidden="true"
                    className="pointer-events-none invisible absolute top-1.5 right-4 inline-flex h-8 rotate-[-5deg] items-center gap-1 rounded-full border-3 border-on-field bg-field-lemon px-3 font-display text-ui font-bold text-on-field [@media(hover:hover)]:group-has-[h3_a:hover]:visible group-has-[h3_a:focus-visible]:visible @max-[11em]:hidden @min-[34em]:top-4 @min-[34em]:right-5 @min-[60em]:group-has-[[data-byline]:not(:empty)]:right-[calc(var(--byline-col)+2.5rem)]"
                >
                    Open
                    <Icon name="open-original" size="inline" />
                </span>
            )}
        </li>
    );
}
