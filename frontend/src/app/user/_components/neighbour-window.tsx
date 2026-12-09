'use client';

// The article's place in its list, in a folder: ↑ newer, the current one and ↓ older in the margin. The end offers only
// the way on, a large Next row. An end of the list keeps its slot, so the window never changes height.

import type { ItemNeighbour } from '@frontpage/shared';
import type { Route } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { TITLE_FOCUS, TITLE_LINK } from '@/features/items/components/article-row';
import { DayFolder } from '@/features/items/components/day-folder';
import { readerDayOptions, timeOf } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';
import { isPlainClick } from '../_lib/plain-click';

interface NeighbourWindowProps {
    listName: string;
    // The list's colour, for the folder's tab and spine and the current row.
    color: string;
    // null while the totals load.
    count: number | null;
    newer: ItemNeighbour | null;
    current: { title: string; sortAt: string };
    older: ItemNeighbour | null;
    hrefFor: (id: string) => Route;
    form: 'margin' | 'end';
    // The margin's newer and older rows step back while the end window is on screen; hover or focus brings one back.
    fadeNeighbours?: boolean;
    // A step to a neighbour in this tab, before the link navigates.
    onStep?: (id: string) => void;
}

interface SlotProps {
    neighbour: ItemNeighbour | null;
    direction: 'newer' | 'older';
    props: NeighbourWindowProps;
    now: Date | null;
}

// Shared with the not-found page's "Newest in" rows, so the same thing looks the same in the reader.
export const WINDOW_ROW = 'relative border-b border-rule-soft last:border-b-0';
export const WINDOW_ROW_PADDING = 'px-4 pt-2.5 pb-3';
export const WINDOW_TIME_LINE = 'flex min-h-[1lh] items-center gap-1 text-meta text-muted tabular-nums';
export const WINDOW_ROW_TITLE = 'font-display text-ui leading-[1.3] wrap-break-word';
// Meta grey is 3.9:1 on the current row's tint; ink-2 holds contrast there.
const CURRENT_TIME_LINE = WINDOW_TIME_LINE.replace('text-muted', 'text-ink-2');
const FADED = 'opacity-60 hover:opacity-100 focus-within:opacity-100';

// A neighbour's title holds a two-line slot, as does the slot at an end of the list: the window's height is fixed. A
// one-line title sits centred in it rather than leaving an empty line under it; the text inside clamps with CLAMP.
export const TWO_LINES = 'flex min-h-[2lh] items-center';
// No `block` beside it: `.block` comes later in the CSS and would switch the clamp off.
export const CLAMP = 'line-clamp-2';
// Next keeps its label above and its time below, so its title takes the top of the slot.
const NEXT_LINES = 'line-clamp-2 min-h-[2lh]';
const NEXT_PADDING = 'pr-14 pb-3.5';
const NEXT_TITLE = 'text-title leading-[1.25] font-bold';

export function NeighbourWindow(props: NeighbourWindowProps) {
    const { listName, color, count, newer, current, older, form } = props;
    const now = useNow();

    // Not in this list (any more): no window at all.
    if (!newer && !older)
        return null;

    const currentStyle = { '--row-field': color };

    return (
        // Both forms can be on the page: the end one is named apart for a screen reader.
        <DayFolder
            group={{ label: `In ${listName}`, range: '' }}
            name={form === 'end' ? `Next in ${listName}` : undefined}
            color={color}
            isToday={false}
            quiet={form === 'margin'}
            // The list's size, not its unread count: never the unread badge's ink pill.
            plainCount
            countLabel={count === null ? '' : String(count)}
            spokenCount={count === null ? '' : `${count} ${count === 1 ? 'article' : 'articles'}`}
        >
            {form === 'margin' && <NeighbourSlot neighbour={newer} direction="newer" props={props} now={now} />}
            {form === 'margin' && (
                <li aria-current="true" className={`${WINDOW_ROW} ${WINDOW_ROW_PADDING} nav-current window-current`} style={currentStyle}>
                    <span aria-hidden="true" className="nav-marker absolute inset-y-0 left-0 w-[3px]" />
                    <p className={CURRENT_TIME_LINE}>
                        {now && <time dateTime={current.sortAt}>{timeOf(current.sortAt, now, readerDayOptions()).label}</time>}
                        {now && ' · '}
                        Reading now
                    </p>
                    <p dir="auto" className={`${WINDOW_ROW_TITLE} font-semibold ${TWO_LINES}`}>
                        <span className={CLAMP}>{current.title}</span>
                    </p>
                </li>
            )}
            <NeighbourSlot neighbour={older} direction="older" props={props} now={now} />
        </DayFolder>
    );
}

// A neighbour's row, or at an end of the list a muted line in a row's height.
function NeighbourSlot({ neighbour, direction, props, now }: SlotProps) {
    const { listName, hrefFor, form, onStep, fadeNeighbours } = props;
    const isNewer = direction === 'newer';
    const isNext = !isNewer && form === 'end';
    const faded = fadeNeighbours ? FADED : '';

    if (!neighbour) {
        // An invisible twin of the row it stands for (the large Next row in the end form) holds its height.
        return (
            <li className={`${WINDOW_ROW} grid transition-opacity duration-200 ${faded}`}>
                <span aria-hidden="true" className={`invisible [grid-area:1/1] ${WINDOW_ROW_PADDING} ${isNext ? NEXT_PADDING : ''}`}>
                    {isNext ? (
                        <>
                            <span className={`block ${WINDOW_ROW_TITLE}`}>
                                <span className="block text-meta">Next</span>
                                <span className={`${NEXT_TITLE} ${NEXT_LINES}`} />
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
                <p className={`flex items-center gap-2 self-center [grid-area:1/1] ${WINDOW_ROW_PADDING} text-meta text-muted`}>
                    <Icon name="caught-up" size="inline" />
                    {isNewer ? `You're at the start of ${listName}.` : `You've reached the end of ${listName}.`}
                </p>
            </li>
        );
    }

    // The large Next row leads with "Next" and its title; its time follows as meta.
    const timeLine = (
        <p className={`${WINDOW_TIME_LINE} ${isNext ? 'mt-1' : ''}`}>
            <Icon name={isNewer ? 'move-up' : 'move-down'} size="inline" />
            {now && <time dateTime={neighbour.sortAt}>{timeOf(neighbour.sortAt, now, readerDayOptions()).label}</time>}
        </p>
    );

    return (
        <li className={`${WINDOW_ROW} group group/row transition-[background-color,opacity] duration-200 hover:bg-ground-2 ${TITLE_FOCUS} ${faded}`}>
            <div className={`${WINDOW_ROW_PADDING} ${isNext ? NEXT_PADDING : ''}`}>
                {!isNext && timeLine}
                <h3 dir="auto" className={`${WINDOW_ROW_TITLE} ${isNext ? '' : `font-medium text-ink-2 ${TWO_LINES}`}`}>
                    {/* Replace: Back after a few steps leaves the reader, not each article in turn. Only the way on (older) is
                        rendered ahead in full; the newer one was usually just read. */}
                    <Link
                        href={hrefFor(neighbour.id)}
                        replace
                        prefetch={isNewer ? undefined : true}
                        onClick={(event) => isPlainClick(event) && onStep?.(neighbour.id)}
                        className={`${TITLE_LINK} ${isNext ? '' : CLAMP}`}
                    >
                        {isNext ? (
                            <span className="block text-meta font-normal text-muted">Next </span>
                        ) : (
                            <span className="sr-only">{isNewer ? 'Newer: ' : 'Older: '}</span>
                        )}
                        <span className={isNext ? `${NEXT_TITLE} ${NEXT_LINES}` : undefined}>{neighbour.title}</span>
                    </Link>
                </h3>
                {isNext && timeLine}
                {isNext && <Icon name="forward" size="action" className="absolute top-1/2 right-4 -translate-y-1/2" />}
            </div>
        </li>
    );
}
