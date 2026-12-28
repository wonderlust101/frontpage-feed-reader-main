'use client';

// The article's place in its list, with a date heading: ↑ newer, the current one and ↓ older in the margin. The end offers only
// the way on, a large Next row. An end of the list keeps its slot, so the window never changes height.

import type { ItemNeighbour } from '@frontpage/shared';
import type { Route } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { TITLE_FOCUS, TITLE_LINK } from '@/features/items/components/article-row';
import { readerDayOptions, timeOf } from '@/features/items/day-groups';
import { inList } from '@/lib/home-name';
import { useNow } from '@/lib/hooks/use-now';
import { isPlainClick } from '../_lib/plain-click';

interface NeighbourWindowProps {
    listName: string;
    // The list's colour (Lemon for All Items): the headings' rule, as a list's date heading, and the current row's tint and
    // bar, as in the sidebar.
    color: string;
    // null while the totals load.
    count: number | null;
    newer: ItemNeighbour | null;
    current: { title: string; sortAt: string; isRead: boolean };
    older: ItemNeighbour | null;
    // By the neighbour's short id, its address part.
    hrefFor: (shortId: string) => Route;
    form: 'margin' | 'end';
    // On Discover: more from one feed, and no word on what the reader has read there.
    isDiscover?: boolean;
    // The margin's newer and older rows step back while the end window is on screen; hover or focus brings one back.
    fadeNeighbours?: boolean;
    // A step to a neighbour in this tab, before the link navigates.
    onStep?: (shortId: string) => void;
}

interface SlotProps {
    neighbour: ItemNeighbour | null;
    direction: 'newer' | 'older';
    props: NeighbourWindowProps;
    now: Date | null;
}

// The window's date heading, shared with the not-found page's "Newest in" list; not sticky, it sits beside the article.
// Its rule is ink here (the not-found page's list); the window draws it in the list's colour, as a list's date heading does.
const WINDOW_HEADING = 'flex items-center gap-2.5 border-b-[3px] border-ink px-4 pb-2 font-display text-ui font-bold';
// Shared with the not-found page's "Newest in" rows, so the same thing looks the same in the reader. Its one column
// may shrink below a long word, so a title wraps inside the panel at large text rather than running out of it.
const WINDOW_ROW = 'relative grid-cols-[minmax(0,1fr)] border-b border-rule-soft last:border-b-0';
const WINDOW_ROW_PADDING = 'px-4 pt-2.5 pb-3';

// Proportional figures: relative times never line up in a column, and tabular ones split "10h" into "1 0h".
const WINDOW_TIME_LINE = 'flex min-h-[1lh] items-center gap-1 text-meta text-muted';
const WINDOW_ROW_TITLE = 'font-display text-ui leading-[1.3] wrap-break-word';
// Meta grey is 3.9:1 on the current row's tint; ink-2 holds contrast there.
const CURRENT_TIME_LINE = WINDOW_TIME_LINE.replace('text-muted', 'text-ink-2');
// While the end window shows, the margin's neighbours step back by tone, never by weight (weight says read or unread) or
// opacity: their titles go to muted text (still 4.5:1, so live links stay readable) and their arrows dim; hover or focus
// brings them back.
const FADED =
    '[&_h3]:text-muted [&_svg]:opacity-50 hover:[&_h3]:text-ink-2 hover:[&_svg]:opacity-100 focus-within:[&_h3]:text-ink-2 focus-within:[&_svg]:opacity-100';

// Every row keeps the height of its longest form (the time line and two title lines; for Next, its label, two title lines
// and the time) through an invisible twin in the same grid cell; the real content sits centred over it, time and title
// together, so a one-line title leaves no hole and stays tied to its time. The window's height never changes.
const TWO_LINES = 'block min-h-[2lh]';
// No `block` beside it: `.block` comes later in the CSS and would switch the clamp off.
const CLAMP = 'line-clamp-2';
const STACKED = '[grid-area:1/1]';
const NEXT_PADDING = 'pr-14 pb-3.5';
const NEXT_TITLE = 'text-title leading-[1.25] font-bold';

// The invisible twin of a row (or of the large Next row) that holds its height.
function RowTwin({ isNext = false }: { isNext?: boolean }) {
    return (
        <span aria-hidden="true" className={`invisible ${STACKED} ${WINDOW_ROW_PADDING} ${isNext ? NEXT_PADDING : ''}`}>
            {isNext ? (
                <>
                    <span className={`block ${WINDOW_ROW_TITLE}`}>
                        <span className={`${NEXT_TITLE} ${TWO_LINES}`} />
                    </span>
                    <span className={`mt-1 block ${WINDOW_TIME_LINE}`} />
                </>
            ) : (
                <>
                    <span className={`block ${WINDOW_TIME_LINE}`} />
                    <span className={`${WINDOW_ROW_TITLE} ${TWO_LINES}`} />
                </>
            )}
        </span>
    );
}

export function NeighbourWindow(props: NeighbourWindowProps) {
    const { listName, color, count, newer, current, older, form, isDiscover = false } = props;
    const now = useNow();

    // Not in this list (any more): no window at all.
    if (!newer && !older)
        return null;

    // The end form says what it offers ("Next in Design"), so its heading differs from the margin's.
    const within = inList(listName);
    const place = isDiscover ? `More from ${listName}` : `${within.charAt(0).toUpperCase()}${within.slice(1)}`;
    const heading = form === 'end' ? `Next ${within}` : place;

    return (
        // Both forms can be on the page: the end one is named apart for a screen reader.
        <section aria-label={heading} className="day-group">
            <h2 className={WINDOW_HEADING} style={{ borderBottomColor: color }}>
                {heading}
                {/* The list's size, not its unread count: labelled, plain text. */}
                {count !== null && <span className="ml-auto text-meta font-normal text-ink-2">{`${count} ${count === 1 ? 'article' : 'articles'}`}</span>}
            </h2>
            <ul className="@container">
                {form === 'margin' && <NeighbourSlot neighbour={newer} direction="newer" props={props} now={now} />}
                {form === 'margin' && (
                    <li aria-current="true" className={`${WINDOW_ROW} grid nav-current window-current`} style={{ '--row-field': color }}>
                        <span aria-hidden="true" className="nav-marker absolute inset-y-0 left-0 w-[3px]" />
                        <RowTwin />
                        {/* Its time is already in the facts above: the row says only that this is the one being read. */}
                        <div className={`${STACKED} self-center ${WINDOW_ROW_PADDING}`}>
                            <p className={CURRENT_TIME_LINE}>Reading now</p>
                            <p dir="auto" className={`${WINDOW_ROW_TITLE} font-semibold ${CLAMP}`}>
                                {/* Kept unread, it leads with the dot as the neighbours do. */}
                                {!isDiscover && !current.isRead && <span aria-hidden="true" className="mr-2 inline-block size-2.5 rounded-full bg-ink align-[0.1em] forced-colors:bg-[CanvasText]" />}
                                {current.title}
                            </p>
                        </div>
                    </li>
                )}
                <NeighbourSlot neighbour={older} direction="older" props={props} now={now} />
            </ul>
        </section>
    );
}

// A neighbour's row, or at an end of the list a muted line in a row's height.
function NeighbourSlot({ neighbour, direction, props, now }: SlotProps) {
    const { listName, hrefFor, form, onStep, fadeNeighbours, isDiscover } = props;
    const isNewer = direction === 'newer';
    const isNext = !isNewer && form === 'end';
    const faded = fadeNeighbours ? FADED : '';

    if (!neighbour) {
        // An invisible twin of the row it stands for (the large Next row in the end form) holds its height.
        return (
            <li className={`${WINDOW_ROW} grid transition-opacity duration-200 ${faded}`}>
                <RowTwin isNext={isNext} />
                <p className={`flex items-center gap-2 self-center [grid-area:1/1] ${WINDOW_ROW_PADDING} text-meta text-muted`}>
                    <Icon name="caught-up" size="inline" />
                    {isNewer ? `You’re at the start of ${listName}.` : `You’ve reached the end of ${listName}.`}
                </p>
            </li>
        );
    }

    const isUnread = !isDiscover && !neighbour.isRead;
    // The large Next row leads with its title; its time follows as meta, with no direction arrow beside the row's →.
    const timeLine = (
        <p className={`${WINDOW_TIME_LINE} ${isNext ? 'mt-1' : ''}`}>
            {!isNext && <Icon name={isNewer ? 'move-up' : 'move-down'} size="inline" />}
            {now && <time dateTime={neighbour.sortAt}>{timeOf(neighbour.sortAt, now, readerDayOptions()).label}</time>}
        </p>
    );

    return (
        <li className={`${WINDOW_ROW} group group/row grid transition-[background-color,opacity] duration-200 hover:bg-ground-2 ${TITLE_FOCUS} ${faded}`}>
            <RowTwin isNext={isNext} />
            <div className={`${STACKED} self-center ${WINDOW_ROW_PADDING} ${isNext ? NEXT_PADDING : ''}`}>
                {!isNext && timeLine}
                {/* Read state as list rows show it: an unread title leads with the ink dot (not a switch here) at full weight;
                    a read one steps back to regular ink-2. The row twin holds the height either way. */}
                <h3 dir="auto" className={`${WINDOW_ROW_TITLE} ${neighbour.isRead ? 'font-normal text-ink-2' : isNext ? '' : 'font-semibold'}`}>
                    {/* Replace: Back after a few steps leaves the reader, not each article in turn. Only the way on (older) is
                        rendered ahead in full; the newer one was usually just read. */}
                    <Link
                        href={hrefFor(neighbour.shortId)}
                        replace
                        prefetch={isNewer ? undefined : true}
                        onClick={(event) => isPlainClick(event) && onStep?.(neighbour.shortId)}
                        className={`${TITLE_LINK} ${isNext ? '' : CLAMP}`}
                    >
                        {/* The end form's tab already says "Next in {list}", so its row is the title alone; the name keeps "Next". */}
                        <span className="sr-only">{`${isNext ? 'Next' : isNewer ? 'Newer' : 'Older'}${isUnread ? ', unread' : ''}: `}</span>
                        <span className={isNext ? `${NEXT_TITLE} ${neighbour.isRead ? 'font-normal' : ''} ${CLAMP}` : undefined}>
                            {isUnread && <span aria-hidden="true" className="mr-2 inline-block size-2.5 rounded-full bg-ink align-[0.1em] forced-colors:bg-[CanvasText]" />}
                            {neighbour.title}
                        </span>
                    </Link>
                </h3>
                {isNext && timeLine}
                {/* Under a pointer the arrow leans 2px the way the row goes. */}
                {isNext && <Icon name="forward" size="action" className="absolute top-1/2 right-4 -translate-y-1/2 transition-[translate] duration-150 ease-out group-hover/row:translate-x-0.5" />}
            </div>
        </li>
    );
}
