'use client';

// The pieces every Subscriptions view draws its rows from, so a category or feed reads the same in all three: its name
// with its dot or letter tile, the pin, the status, and the inline rename that takes the name's place.

import type { Subscription } from '@frontpage/shared';
import { useId, useState, useSyncExternalStore, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { HealthMark } from '@/components/ui/health-mark';
import { Icon } from '@/components/ui/icon';
import type { ReaderCategory } from '@/features/categories/reader-categories';
import type { ManagerSort, SortDirection } from '../_lib/manager-view';
import { useSettings, useSettingsActions } from '../_lib/settings-store';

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

// On a phone in Select mode, a tap anywhere on a row (not on one of its controls) toggles it; otherwise undefined.
export function useRowTap(): (key: string) => ((event: MouseEvent<HTMLElement>) => void) | undefined {
    const isSelecting = useSettings((state) => state.isSelecting);
    const { toggle } = useSettingsActions();

    return (key) =>
        isSelecting
            ? (event) => {
                    if (!(event.target instanceof Element) || !event.target.closest('a, button, select, input, label, textarea'))
                        toggle(key);
                }
            : undefined;
}

interface InlineRenameProps {
    label: string;
    // The saved name: submitting it unchanged just closes the form.
    initial: string;
    // What the field opens with instead, and why it was refused: a rename the server turned down reopens this way.
    draft?: string;
    initialError?: string;
    placeholder?: string;
    maxLength: number;
    // Resolves to why it wasn't saved, or nothing when it was.
    onSave: (name: string) => Promise<string | undefined>;
    onDone: () => void;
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

// A feed's letter in its category's color: feeds' own icons come from any site, which the page doesn't load.
export function FeedTile({ title, color }: { title: string; color: string }) {
    return (
        <span
            aria-hidden="true"
            className="fill-edge grid size-6 flex-none place-items-center rounded-tag font-display text-meta leading-none font-bold text-on-field"
            style={{ background: color }}
        >
            {title.trim().charAt(0).toUpperCase() || '·'}
        </span>
    );
}

// A renamed feed keeps its own title underneath, so the reader still knows which feed it is.
export function FeedLabel({ feed, color, detail }: { feed: Subscription; color: string; detail?: ReactNode }) {
    return (
        <span className="flex min-w-0 items-start gap-3">
            <span className="flex h-6 items-center">
                <FeedTile title={feed.title} color={color} />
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

// Failing or Dead in the house health mark (a crossed line and the word), and nothing for a feed that needs nothing.
export function StatusMark({ feed }: { feed: Subscription }) {
    if (feed.health !== 'error' && feed.health !== 'dead')
        return null;

    return <HealthMark health={feed.health === 'dead' ? 'dead' : 'failing'} />;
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

// The house text field's edge in a row's height: it thickens inward on focus, and turns to a 2px error edge when the
// name is refused, with the reason tied to the field.
export function InlineRename({ label, initial, draft, initialError, placeholder, maxLength, onSave, onDone }: InlineRenameProps) {
    const errorId = useId();
    const [value, setValue] = useState(draft ?? initial);
    const [error, setError] = useState<string | null>(initialError ?? null);
    const [isSaving, setIsSaving] = useState(false);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (value.trim() === initial) {
            onDone();

            return;
        }

        setIsSaving(true);

        const problem = await onSave(value);

        setIsSaving(false);

        if (problem) {
            setError(problem);

            return;
        }

        onDone();
    }

    return (
        // Escape cancels from anywhere in the form, Save and Cancel included, as it closes a menu.
        <form
            onSubmit={save}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    onDone();
                }
            }}
            className="flex w-full flex-wrap items-center gap-2"
        >
            <input
                // The reader just chose Rename, so the field they asked for takes focus.

                autoFocus
                aria-label={label}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                value={value}
                placeholder={placeholder}
                maxLength={maxLength}
                onChange={(event) => setValue(event.target.value)}
                onFocus={(event) => event.currentTarget.select()}
                className={`text-field-input h-9 min-w-40 flex-1 rounded-control bg-control-fill px-3 text-ui text-ink placeholder:text-muted ${error ? 'border-2 border-error' : 'border-[1.5px] border-control-edge'}`}
            />
            <Button type="submit" size="compact" disabled={isSaving} aria-busy={isSaving || undefined}>
                {isSaving ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="quiet" size="compact" onClick={onDone}>
                Cancel
            </Button>
            {error && (
                <p id={errorId} role="alert" className="flex w-full items-start gap-1.5 text-meta font-semibold text-error">
                    <Icon name="error" size="inline" className="mt-0.5" />
                    {error}
                </p>
            )}
        </form>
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

// "3 Oct", with the year once it isn't this year's.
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

    const format = new Intl.DateTimeFormat('en-GB', { ...DATE_SHAPES[shape], timeZone });

    DATE_FORMATS.set(key, format);

    return format;
}

function subscribeToNothing(): () => void {
    return () => {};
}
