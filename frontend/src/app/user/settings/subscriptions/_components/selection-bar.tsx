'use client';

// The ink bar over the search row while anything is selected: only what fits the selection (a mix can only be pinned)
// and why, and the search or filters it covers; Alt+A brings focus here.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { Icon } from '@/components/ui/icon';
import { LAYOUT_ICONS, layoutName } from '../../../_lib/resolve-layout';
import type { FeedDestination } from '@/features/subscriptions/reader-subscriptions';
import { plural } from '../../_lib/plural';
import { batchLimitHint, feedCounts, selectionLabel, type SelectionSummary } from '../_lib/manager-view';

interface SelectionBarProps {
    summary: SelectionSummary;
    // "Select all 12 feeds", or null once they all are.
    selectAllLabel: string | null;
    onSelectAll: () => void;
    onClear: () => void;
    destinations: FeedDestination[];
    onMove: (categoryId: string | null) => void;
    // Move to › New category…: the form opens, and the feeds go into what it makes.
    onMoveToNew: () => void;
    // Every picked row's layout; null is "Same as" each one's parent.
    onLayout: (layout: PageLayout | null) => void;
    // The search or filters narrowing the list ("“css”, Needs attention"), or null; pressing it clears them.
    filtered: { text: string; label: string } | null;
    onClearFiltered: () => void;
    onUnsubscribe: () => void;
    onDelete: () => void;
    pinLabel: 'Pin' | 'Unpin';
    onPin: () => void;
    // Every feed, to count what moves to Uncategorized when categories go.
    feedsByCategory: ReturnType<typeof feedCounts>;
}

const ON_INK_BUTTON = 'on-ink-button flex h-9 items-center gap-1.5 rounded-control px-3 text-ui font-semibold pointer-coarse:h-11';

const ON_INK_LINK = 'flex min-h-9 items-center px-1 text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:min-h-11 pointer-coarse:px-2';

export function SelectionBar(props: SelectionBarProps) {
    const { summary, selectAllLabel, onSelectAll, onClear, filtered, onClearFiltered } = props;
    const barRef = useRef<HTMLDivElement>(null);
    const actionsRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        // Alt+A from anywhere lands on the first action, so a keyboard user deep in a long list needn't tab back up. The
        // key's code, not its character: Alt+A types "å" on a Mac.
        function jumpToActions(event: KeyboardEvent) {
            if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyA')
                return;

            event.preventDefault();
            actionsRef.current?.querySelector<HTMLElement>('button')?.focus();
        }

        window.addEventListener('keydown', jumpToActions);

        return () => window.removeEventListener('keydown', jumpToActions);
    }, []);

    // The link removes itself once everything is selected, so focus moves on to the first action rather than being lost.
    function selectAll() {
        onSelectAll();
        requestAnimationFrame(() => actionsRef.current?.querySelector<HTMLElement>('button')?.focus());
    }

    useEffect(() => {
        // On a phone the bar wraps to two or three lines, so the toast above it reads its real height. It is set on the
        // toast's anchor alone: set on <html>, it would restyle every row of a long table.
        // shortcut: an anchor that remounts (the phone drawer closing) falls back to 6rem until the bar resizes again.
        const bar = barRef.current;
        const anchors = () => document.querySelectorAll<HTMLElement>('.toast-anchor');
        const observer = new ResizeObserver(([entry]) => {
            for (const anchor of anchors())
                anchor.style.setProperty('--bottom-bar-height', `${entry?.borderBoxSize[0]?.blockSize ?? 0}px`);
        });

        if (bar)
            observer.observe(bar);

        return () => {
            observer.disconnect();

            for (const anchor of anchors())
                anchor.style.removeProperty('--bottom-bar-height');
        };
    }, []);

    return (
        // A container, so "Select all" shows only where the bar has room for it, whatever the window or text size.
        <div
            ref={barRef}
            data-bottom-bar
            className="@container flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 rounded-control bg-ink px-3 py-1 text-ground max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:rounded-none max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
            <span className="flex flex-none items-center gap-3">
                {/* Drawn as the mixed box it stands for, but it is a button: pressing it only ever clears. */}
                <button type="button" onClick={onClear} className="on-ink-button grid size-5 place-items-center rounded-tag border-[1.5px] border-ground bg-ground max-md:hidden">
                    <span aria-hidden="true" className="clear-dash h-0.5 w-2.5 rounded-full bg-ink" />
                    <span className="sr-only">Clear the selection</span>
                </button>
                {/* A narrow bar (a laptop with the sidebar open) says "2 selected", so the actions keep one line. */}
                <span className="font-bold @max-[44rem]:hidden">{selectionLabel(summary)}</span>
                <span className="font-bold @min-[44rem]:hidden">{(summary.categories.length + summary.feeds.length).toLocaleString('en')} selected</span>
                {selectAllLabel && (
                    // A narrower bar leaves it to the list head's box, so the actions keep their line.
                    <button type="button" onClick={selectAll} className={`${ON_INK_LINK} @max-[50rem]:hidden`}>
                        {selectAllLabel}
                    </button>
                )}
            </span>
            {/* From md the search and the hint share what room is left (from nothing, so they never wrap the bar) and end
                in an ellipsis, the hint first; all of each in its title, and read in full. The bar wraps only when its
                count and actions alone don't fit, as at a large text size. */}
            {(filtered || hint(props)) && (
                <span className="flex min-w-0 items-center gap-3 max-md:order-last max-md:w-full md:flex-1 md:basis-0">
                    {filtered && (
                        <button
                            type="button"
                            aria-label={filtered.label}
                            title={filtered.label}
                            onClick={onClearFiltered}
                            className="on-ink-button flex h-7 min-w-0 shrink items-center gap-1 rounded-chip border border-ground/50 px-2.5 text-meta font-semibold max-md:hidden"
                        >
                            <span className="truncate">{filtered.text}</span>
                            <Icon name="close" size="inline" className="flex-none" />
                        </button>
                    )}
                    {hint(props) && (
                        <span title={hint(props) ?? undefined} className="min-w-0 shrink-[9] text-meta text-ground/80 md:truncate">
                            {hint(props)}
                        </span>
                    )}
                </span>
            )}
            <span ref={actionsRef} aria-keyshortcuts="Alt+A" className="ml-auto flex flex-none items-center gap-2">
                {actions(props)}
                <button type="button" onClick={onClear} className={ON_INK_LINK}>
                    Clear
                </button>
            </span>
        </div>
    );
}

function hint({ summary, feedsByCategory }: SelectionBarProps): string | null {
    if (summary.kind === 'mixed')
        return 'Pick one kind to delete or unsubscribe.';

    if (summary.kind === 'feeds')
        return batchLimitHint(summary);

    if (summary.kind === 'categories') {
        const moving = summary.categories.reduce((total, category) => total + (feedsByCategory.get(category.id) ?? 0), 0);

        return moving === 0 ? null : `${plural(moving, 'feed goes', 'feeds go')} to Uncategorized.`;
    }

    return null;
}

function actions({ summary, destinations, onMove, onMoveToNew, onLayout, onUnsubscribe, onDelete, pinLabel, onPin }: SelectionBarProps): ReactNode {
    switch (summary.kind) {
        case 'feeds': {
            if (batchLimitHint(summary))
                return null;

            const moves: RowAction[] = [
                ...destinations.map((destination): RowAction => ({
                    kind: 'item',
                    key: destination.id ?? 'uncategorized',
                    label: destination.name,
                    lead: <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: destination.color }} />,
                    onSelect: () => onMove(destination.id),
                })),
                { kind: 'separator', key: 'before-new' },
                { kind: 'item', key: 'new', icon: 'add-feed', label: 'New category…', onSelect: onMoveToNew },
            ];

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
                    <LayoutMenu label={`Layout for ${plural(summary.feeds.length, 'feed', 'feeds')}`} parent="their category" onLayout={onLayout} />
                    <button type="button" aria-haspopup="dialog" onClick={onUnsubscribe} className={`${ON_INK_BUTTON} border-[1.5px] border-error-inverse text-error-inverse hover:bg-ground/10`}>
                        Unsubscribe…
                    </button>
                </>
            );
        }
        case 'categories':
            return (
                <>
                    <LayoutMenu label={`Layout for ${plural(summary.categories.length, 'category', 'categories')}`} parent="All items" onLayout={onLayout} />
                    <button type="button" aria-haspopup="dialog" onClick={onDelete} className={`${ON_INK_BUTTON} border-[1.5px] border-error-inverse text-error-inverse hover:bg-ground/10`}>
                        Delete {plural(summary.categories.length, 'category', 'categories')}…
                    </button>
                </>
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

// One layout for every picked row, or "Same as" each one's parent: the row menus' Layout choices, without a current one.
function LayoutMenu({ label, parent, onLayout }: { label: string; parent: string; onLayout: (layout: PageLayout | null) => void }) {
    const choices: RowAction = {
        kind: 'choices',
        key: 'layout',
        icon: 'layout-list',
        label: 'Layout',
        items: [
            ...PAGE_LAYOUTS.map((layout) => ({ kind: 'item' as const, key: layout, icon: LAYOUT_ICONS[layout], label: layoutName(layout), current: false, onSelect: () => onLayout(layout) })),
            { kind: 'item' as const, key: 'same', label: `Same as ${parent}`, current: false, onSelect: () => onLayout(null) },
        ],
    };

    return (
        <RowActions
            label={label}
            groups={[[choices]]}
            trigger={{
                content: (
                    <>
                        Layout
                        <Icon name="expand" size="inline" />
                    </>
                ),
                className: `${ON_INK_BUTTON} bg-ground text-ink hover:bg-ground-2`,
            }}
        />
    );
}
