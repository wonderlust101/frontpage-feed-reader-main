// One article as a Media row: the List row's time, title, byline and menu, with the article's picture (`picture`, an
// ItemPicture at 3:2) between the time and the text on a wide row, and as a full-width 3:1 band above the title on a stacked one.

import type { ComponentProps, ReactNode } from 'react';
import type { RowTime } from '../day-groups';
import { ArticleRowText, ArticleRowTime, BylineTime, ROW_ACTIONS_SLOT, ROW_ARTICLE, ROW_ITEM } from './article-row';

interface MediaRowProps extends ComponentProps<typeof ArticleRowText> {
    time: RowTime;
    status?: ReactNode;
    actions?: ReactNode;
    picture: ReactNode;
}

// Shared with the skeleton, as the List row's are. Time, the 150px picture (its cell's 1.5rem left padding is the gap from
// the time's rule), then the text; from 34em to 52em the time leads the byline line instead (F1), so the title keeps the width.
export const MEDIA_GRID =
    'grid grid-cols-[minmax(0,1fr)] @min-[34em]:grid-cols-[calc(150px+1.25rem)_minmax(0,1fr)] @min-[52em]:grid-cols-[9.5em_calc(150px+1.5rem)_minmax(0,1fr)]';
export const MEDIA_TIME_MID = '@min-[34em]:@max-[52em]:sr-only';
const MEDIA_TIME_INLINE = 'hidden @min-[34em]:@max-[52em]:inline-flex';
const MEDIA_BYLINE_TIME_ONLY = '[&:not(:has(>:not([data-lead])))]:@max-[34em]:hidden [&:not(:has(>:not([data-lead])))]:@min-[52em]:hidden';

// Stacked, the band spans the row's padding under the time line, cropped to 3:1; wide, the picture starts at the title's top.
// A box with no picture's address drops with its cell on a stacked row (components.css), so the row is text only.
export const PICTURE_CELL =
    'media-picture px-5 pt-1.5 pb-[calc(var(--density)*0.5rem)] @max-[34em]:*:aspect-[3/1] @min-[34em]:pr-0 @min-[34em]:pl-5 @min-[52em]:pl-6 @min-[34em]:py-[calc(var(--density)*1.375rem)]';

// As the List row's, and a stacked title's ring also takes in the band above it: (row width − padding) ÷ 3 and its cell's padding.
const FOCUS_SCROLL_MARGIN =
    '[&_:is(a,button)]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+0.5rem)] [&_h3_a]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+max(2.5rem,var(--density)*1.125rem+1.75rem)+0.75rem+(100cqw-2.5rem)/3+var(--density)*0.5rem)] @min-[34em]:[&_h3_a]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+var(--density)*1.375rem)]';

export function MediaRow({ item, time, target, hasOriginal, onOpen, status, actions, picture, children }: MediaRowProps) {
    return (
        <li className={`${ROW_ITEM} ${FOCUS_SCROLL_MARGIN}`}>
            <article tabIndex={-1} className={`${MEDIA_GRID} ${ROW_ARTICLE}`}>
                <ArticleRowTime time={time} status={status} isUnread={!item.isRead} className={MEDIA_TIME_MID} />
                <div className={PICTURE_CELL}>{picture}</div>
                <ArticleRowText
                    item={item}
                    target={target}
                    hasOriginal={hasOriginal}
                    onOpen={onOpen}
                    lead={<BylineTime time={time} status={status} isUnread={!item.isRead} className={MEDIA_TIME_INLINE} />}
                    bylineClass={MEDIA_BYLINE_TIME_ONLY}
                >
                    {children}
                </ArticleRowText>
                {/* Inside the article, as a card's is, so moving by article reaches it; placed against the row (li). */}
                {actions && <span className={ROW_ACTIONS_SLOT}>{actions}</span>}
            </article>
        </li>
    );
}
