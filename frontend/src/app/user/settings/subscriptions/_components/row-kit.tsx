'use client';

// The pieces every Subscriptions view draws its rows from, so a category or feed reads the same in all three: its name
// with its dot or letter tile, the pin and the status.

import type { Subscription } from '@frontpage/shared';
import { useSyncExternalStore, type ReactNode } from 'react';
import { feedStatus } from '@/app/user/_lib/feed-status';
import { FeedTile, feedInitial } from '@/components/ui/feed-tile';
import { HealthMark } from '@/components/ui/health-mark';
import { Icon } from '@/components/ui/icon';
import type { ReaderCategory } from '@/features/categories/reader-categories';
import type { ManagerSort, SortDirection } from '../_lib/manager-view';

// What a view needs from the manager to draw a row: the selection, the menus and the rename form.
export interface RowKit {
    // The rename form in the row's name cell, or null while it isn't being renamed.
    renameForm: (key: string) => ReactNode;
    categoryMenu: (category: ReaderCategory) => ReactNode;
    feedMenu: (feed: Subscription) => ReactNode;
    // A category's dot color and name; null is Uncategorized.
    fieldColor: (categoryId: string | null) => string;
    categoryName: (categoryId: string | null) => string;
}

// A selected row keeps its tint under the pointer; any other row takes ground 2 on hover.
export const SELECTED_ROW = 'bg-row-picked row-picked';

export const ROW_HOVER = 'hover:bg-ground-2';

// On a phone, selection boxes show only once the reader taps Select (the manager marks itself data-selecting).
export const SELECTION_CELL = 'max-md:hidden max-md:group-data-[selecting=true]/manager:table-cell';

export const SELECTION_BOX = 'max-md:hidden max-md:group-data-[selecting=true]/manager:grid';

// The dot keeps to the first line when a long name wraps, as the sidebar's rows do; the pin follows the last word.
export function CategoryLabel({ name, color, isPinned }: { name: string; color: string; isPinned: boolean }) {
    return (
        <span className="flex min-w-0 items-start gap-2.5">
            <span className="flex h-6 flex-none items-center">
                <span aria-hidden="true" className="field-dot fill-edge size-3 rounded-full" style={{ background: color }} />
            </span>
            <span className="min-w-0 leading-6 break-words">
                {name}
                {isPinned && <PinMark />}
            </span>
        </span>
    );
}

// A renamed feed keeps its own title underneath, so the reader still knows which feed it is.
export function FeedLabel({ feed, color, detail }: { feed: Subscription; color: string; detail?: ReactNode }) {
    return (
        <span className="flex min-w-0 items-start gap-3">
            <span className="flex h-6 items-center">
                <FeedTile initial={feedInitial(feed.title)} color={color} size="md" iconUrl={feed.iconUrl} loading="lazy" />
            </span>
            <span className="flex min-w-0 flex-col">
                <span className="min-w-0 leading-6 font-semibold break-words">
                    {feed.title}
                    {feed.pinPosition !== null && <PinMark />}
                </span>
                {feed.customTitle && <span className="text-meta text-muted">{feed.feedTitle}</span>}
                {detail}
            </span>
        </span>
    );
}

// The feed's own health words in the house health mark (an icon and the word): broken or quiet, and nothing for a
// working feed. Quiet isn't broken, so Needs attention still leaves it out.
export function StatusMark({ feed }: { feed: Subscription }) {
    if (feed.health === 'active')
        return null;

    return <HealthMark health={feed.health === 'error' ? 'failing' : feed.health} label={feedStatus(feed)?.pill} />;
}

// Inline after the name's last word, so a wrapped name keeps it beside the text.
export function PinMark() {
    return <Icon name="pin" size="inline" label="Pinned" className="ml-1.5 inline-block -translate-y-px align-middle text-ink-2" />;
}

interface SortHeaderProps {
    label: string;
    sort: ManagerSort;
    current: { sort: ManagerSort; direction: SortDirection };
    onSort: (sort: ManagerSort) => void;
    className?: string;
}

// A column heading that sorts by it; aria-sort says which way.
export function SortHeader({ label, sort, current, onSort, className = '' }: SortHeaderProps) {
    const isCurrent = current.sort === sort;
    const ariaSort = isCurrent ? (current.direction === 'asc' ? 'ascending' : 'descending') : undefined;

    return (
        <th scope="col" role="columnheader" aria-sort={ariaSort} className={`self-end py-2 pr-3 text-left align-bottom ${className}`}>
            <button type="button" onClick={() => onSort(sort)} className="-mx-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-toggle px-1.5 text-ui font-semibold hover:bg-ink/6 pointer-coarse:min-h-11">
                {label}
                <Icon name={isCurrent ? (current.direction === 'asc' ? 'move-up' : 'move-down') : 'sort'} size="inline" className={isCurrent ? '' : 'text-muted'} />
            </button>
        </th>
    );
}

// The server renders the date in UTC; once the page is live it turns to the reader's own time zone. Hydration uses the
// server's value, so the two never disagree mid-render, and only a date near midnight can change.
export function SubscribedDate({ createdAt }: { createdAt: string }) {
    const isLive = useSyncExternalStore(subscribeToNothing, () => true, () => false);

    return (
        <time dateTime={createdAt} className="tabular-nums">
            {formatSubscribed(createdAt, isLive ? undefined : 'UTC')}
        </time>
    );
}

// "Oct 3", with the year once it isn't this year's.
function formatSubscribed(createdAt: string, timeZone: string | undefined): string {
    const date = new Date(createdAt);
    const year = (when: Date) => dateFormat('year', timeZone).format(when);

    return dateFormat(year(date) === year(new Date()) ? 'day' : 'dayAndYear', timeZone).format(date);
}

const DATE_SHAPES: Record<'year' | 'day' | 'dayAndYear', Intl.DateTimeFormatOptions> = {
    year: { year: 'numeric' },
    day: { day: 'numeric', month: 'short' },
    dayAndYear: { day: 'numeric', month: 'short', year: 'numeric' },
};

const DATE_FORMATS = new Map<string, Intl.DateTimeFormat>();

// Built once per shape and time zone: a table of a thousand feeds would otherwise build three for every row it draws.
function dateFormat(shape: keyof typeof DATE_SHAPES, timeZone: string | undefined): Intl.DateTimeFormat {
    const key = `${shape} ${timeZone ?? ''}`;
    const known = DATE_FORMATS.get(key);

    if (known)
        return known;

    const format = new Intl.DateTimeFormat('en-US', { ...DATE_SHAPES[shape], timeZone });

    DATE_FORMATS.set(key, format);

    return format;
}

function subscribeToNothing(): () => void {
    return () => {};
}
