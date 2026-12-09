'use client';

// The article's place in its list, in a folder: ↑ newer, the current one (margin only) and ↓ older, which the end
// shows as a large Next row. An end of the list keeps its slot, so the window never changes height.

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
    // A step to a neighbour in this tab, before the link navigates.
    onStep?: (id: string) => void;
}

interface SlotProps {
    neighbour: ItemNeighbour | null;
    direction: 'newer' | 'older';
    props: NeighbourWindowProps;
    now: Date | null;
}

const ROW = 'relative border-b border-rule-soft last:border-b-0';
const ROW_PADDING = 'px-4 pt-2.5 pb-3';
const TIME_LINE = 'flex min-h-[1lh] items-center gap-1 text-meta text-muted tabular-nums';
const ROW_TITLE = 'font-display text-ui leading-[1.3] wrap-break-word';
// A neighbour's title is two lines, clamped or kept, as is the slot at an end of the list: the window's height is fixed.
// No `block` beside it: `.block` comes later in the CSS and would switch the clamp off.
const TWO_LINES = 'line-clamp-2 min-h-[2lh]';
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
        <DayFolder group={{ label: `In ${listName}`, range: '' }} name={form === 'end' ? `Next in ${listName}` : undefined} color={color} isToday={false} countLabel={count === null ? '' : String(count)} spokenCount={count === null ? '' : `${count} ${count === 1 ? 'article' : 'articles'}`}>
            <NeighbourSlot neighbour={newer} direction="newer" props={props} now={now} />
            {form === 'margin' && (
                <li aria-current="true" className={`${ROW} ${ROW_PADDING} nav-current`} style={currentStyle}>
                    <span aria-hidden="true" className="nav-marker absolute inset-y-0 left-0 w-[3px]" />
                    <p className={TIME_LINE}>
                        {now && <time dateTime={current.sortAt}>{timeOf(current.sortAt, now, readerDayOptions()).label}</time>}
                        {now && ' · '}
                        Reading now
                    </p>
                    <p dir="auto" className={`${ROW_TITLE} font-bold`}>
                        {current.title}
                    </p>
                </li>
            )}
            <NeighbourSlot neighbour={older} direction="older" props={props} now={now} />
        </DayFolder>
    );
}

// A neighbour's row, or at an end of the list a muted line in a row's height.
function NeighbourSlot({ neighbour, direction, props, now }: SlotProps) {
    const { listName, hrefFor, form, onStep } = props;
    const isNewer = direction === 'newer';
    const isNext = !isNewer && form === 'end';

    if (!neighbour) {
        // An invisible twin of the row it stands for (the large Next row in the end form) holds its height.
        return (
            <li className={`${ROW} grid`}>
                <span aria-hidden="true" className={`invisible [grid-area:1/1] ${ROW_PADDING} ${isNext ? NEXT_PADDING : ''}`}>
                    <span className={`block ${TIME_LINE}`} />
                    {isNext ? (
                        <span className={`block ${ROW_TITLE}`}>
                            <span className="block text-meta">Next</span>
                            <span className={`${NEXT_TITLE} ${TWO_LINES}`} />
                        </span>
                    ) : (
                        <span className={`${ROW_TITLE} ${TWO_LINES}`} />
                    )}
                </span>
                <p className={`flex items-center gap-2 self-center [grid-area:1/1] ${ROW_PADDING} text-meta text-muted`}>
                    <Icon name="caught-up" size="inline" />
                    {isNewer ? `You're at the start of ${listName}.` : `You've reached the end of ${listName}.`}
                </p>
            </li>
        );
    }

    return (
        <li className={`${ROW} group group/row transition-colors hover:bg-ground-2 ${TITLE_FOCUS}`}>
            <div className={`${ROW_PADDING} ${isNext ? NEXT_PADDING : ''}`}>
                <p className={TIME_LINE}>
                    <Icon name={isNewer ? 'move-up' : 'move-down'} size="inline" />
                    {now && <time dateTime={neighbour.sortAt}>{timeOf(neighbour.sortAt, now, readerDayOptions()).label}</time>}
                </p>
                <h3 dir="auto" className={`${ROW_TITLE} ${isNext ? '' : `font-semibold ${TWO_LINES}`}`}>
                    {/* Replace: Back after a few steps leaves the reader, not each article in turn. Only the way on (older) is
                        rendered ahead in full; the newer one was usually just read. */}
                    <Link
                        href={hrefFor(neighbour.id)}
                        replace
                        prefetch={isNewer ? undefined : true}
                        onClick={(event) => isPlainClick(event) && onStep?.(neighbour.id)}
                        className={TITLE_LINK}
                    >
                        {isNext ? <span className="block text-meta font-normal text-muted">Next </span> : <span className="sr-only">{isNewer ? 'Newer: ' : 'Older: '}</span>}
                        <span className={isNext ? `${NEXT_TITLE} ${TWO_LINES}` : undefined}>{neighbour.title}</span>
                    </Link>
                </h3>
                {isNext && <Icon name="forward" size="action" className="absolute top-1/2 right-4 -translate-y-1/2" />}
            </div>
        </li>
    );
}
