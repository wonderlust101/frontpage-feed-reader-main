'use client';

// The ink toolbar that takes the search row's place while anything is selected (on a phone, the screen's foot). It
// offers only what fits the selection: feeds move or unsubscribe, categories delete, and a mix can only be pinned, with a
// line saying why. The count is announced politely as it changes.

import { useEffect, useRef, type ReactNode } from 'react';
import { RowActions, type RowAction } from '@/components/app-shell/row-actions';
import { Icon } from '@/components/ui/icon';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import type { FeedDestination } from '@/features/subscriptions/components/feed-row-menu';
import { batchLimitHint, feedCounts, plural, selectionLabel, type SelectionSummary } from '@/features/subscriptions/library-view';

type SelectionBarProps = {
    summary: SelectionSummary;
    // How many rows the view shows, and whether all of them are selected.
    shownCount: number;
    allShownSelected: boolean;
    onSelectAll: () => void;
    onClear: () => void;
    destinations: FeedDestination[];
    onMove: (categoryId: string | null) => void;
    onUnsubscribe: () => void;
    onDelete: () => void;
    pinLabel: 'Pin' | 'Unpin';
    onPin: () => void;
    // Every feed, to count what moves to Uncategorized when categories go.
    feedsByCategory: ReturnType<typeof feedCounts>;
};

const ON_INK_BUTTON = 'flex h-9 items-center gap-1.5 rounded-control px-3 text-ui font-semibold';

export function SelectionBar(props: SelectionBarProps) {
    const { summary, shownCount, allShownSelected, onSelectAll, onClear } = props;
    const barRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // On a phone the bar wraps to two or three lines, so the toast above it reads its real height.
        const bar = barRef.current;
        const root = document.documentElement;
        const observer = new ResizeObserver(([entry]) => root.style.setProperty('--bottom-bar-height', `${entry?.borderBoxSize[0]?.blockSize ?? 0}px`));

        if (bar)
            observer.observe(bar);

        return () => {
            observer.disconnect();
            root.style.removeProperty('--bottom-bar-height');
        };
    }, []);

    return (
        <div
            ref={barRef}
            data-bottom-bar
            className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 rounded-control bg-ink px-3 py-1 text-ground max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:rounded-none max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
            <span className="flex items-center gap-3">
                <span className="max-md:hidden [&_input]:border-ground [&_input:checked]:bg-ground [&_input:indeterminate]:bg-ground [&_span]:bg-ink [&_svg]:text-ink">
                    <SelectCheckbox label="Clear the selection" checked={false} mixed onChange={onClear} />
                </span>
                <span aria-live="polite" className="font-bold">
                    {selectionLabel(summary)}
                </span>
                {!allShownSelected && (
                    <button type="button" onClick={onSelectAll} className="text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 max-md:hidden">
                        Select all {shownCount.toLocaleString('en')}
                    </button>
                )}
            </span>
            {hint(props) && <span className="text-meta text-ground/80 max-md:w-full max-md:order-last">{hint(props)}</span>}
            <span className="ml-auto flex items-center gap-2">
                {actions(props)}
                <button type="button" onClick={onClear} className="px-1 text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2">
                    Clear
                </button>
            </span>
        </div>
    );
}

function hint({ summary, feedsByCategory }: SelectionBarProps): string | null {
    if (summary.kind === 'mixed')
        return 'Delete and Unsubscribe need one kind selected.';

    if (summary.kind === 'feeds')
        return batchLimitHint(summary);

    if (summary.kind === 'categories') {
        const moving = summary.categories.reduce((total, category) => total + (feedsByCategory.get(category.id) ?? 0), 0);

        return moving === 0 ? null : `Their ${plural(moving, 'feed moves', 'feeds move')} to Uncategorized.`;
    }

    return null;
}

function actions({ summary, destinations, onMove, onUnsubscribe, onDelete, pinLabel, onPin }: SelectionBarProps): ReactNode {
    switch (summary.kind) {
        case 'feeds': {
            if (batchLimitHint(summary))
                return null;

            const moves: RowAction[] = destinations.map((destination) => ({
                kind: 'item',
                key: destination.id ?? 'uncategorized',
                label: destination.name,
                lead: <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: destination.color }} />,
                onSelect: () => onMove(destination.id),
            }));

            return (
                <>
                    <RowActions
                        label={`Move ${plural(summary.feeds.length, 'feed', 'feeds')} to`}
                        groups={[moves]}
                        trigger={{
                            content: (
                                <>
                                    Move to
                                    <Icon name="expand" size="inline" />
                                </>
                            ),
                            className: `${ON_INK_BUTTON} bg-ground text-ink hover:bg-ground-2`,
                        }}
                    />
                    <button type="button" aria-haspopup="dialog" onClick={onUnsubscribe} className={`${ON_INK_BUTTON} border-[1.5px] border-toast-error text-toast-error hover:bg-ground/10`}>
                        Unsubscribe…
                    </button>
                </>
            );
        }
        case 'categories':
            return (
                <button type="button" aria-haspopup="dialog" onClick={onDelete} className={`${ON_INK_BUTTON} border-[1.5px] border-toast-error text-toast-error hover:bg-ground/10`}>
                    Delete {plural(summary.categories.length, 'category', 'categories')}…
                </button>
            );
        case 'mixed':
            return (
                <button type="button" onClick={onPin} className={`${ON_INK_BUTTON} bg-ground text-ink hover:bg-ground-2`}>
                    <Icon name={pinLabel === 'Pin' ? 'pin' : 'unpin'} size="inline" />
                    {pinLabel}
                </button>
            );
        default:
            return null;
    }
}
