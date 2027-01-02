'use client';

// The ink bar over the search row while anything is selected: only what fits the selection and why, and the search or
// filters it covers; Alt+A brings focus here.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { Icon } from '@/components/ui/icon';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';
import type { FeedDestination } from '@/features/subscriptions/reader-subscriptions';
import { HOME_NAME } from '@/lib/home-name';
import { plural } from '../../_lib/plural';
import { batchLimitHint, feedCounts, selectionLabel, type SelectionSummary } from '../_lib/manager-view';

interface SelectionBarProps {
    summary: SelectionSummary;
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

const ON_INK_BUTTON = 'on-ink-button flex h-9 items-center gap-1.5 rounded-control px-3 text-ui font-semibold whitespace-nowrap pointer-coarse:h-11';

// Under 48rem (a laptop with the sidebar open, or large text) the bar keeps one line: Layout and Pin keep only their
// icons (the word stays their name) and the Clear word goes, as the box the bar starts with clears. A phone's bar does
// the same once large text makes its actions scroll.
const NARROW_WORD = 'md:@max-[48rem]:sr-only max-md:@max-[17rem]:sr-only';

// Focus a key moved, ringed even after a mouse tick (Chromium doesn't count Alt+A as keyboard use); not in the DOM types yet.
const SHOW_RING: FocusOptions & { focusVisible: boolean } = { focusVisible: true };

const ON_INK_LINK = 'flex min-h-9 items-center px-1 text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:min-h-11 pointer-coarse:px-2';

export function SelectionBar(props: SelectionBarProps) {
    const { summary, onClear, filtered, onClearFiltered } = props;
    const barRef = useRef<HTMLDivElement>(null);
    const actionsRef = useRef<HTMLSpanElement>(null);
    const zone = filtered !== null || hint(props) !== null;

    useEffect(() => {
        // Alt+A from anywhere lands on the first action, so a keyboard user deep in a long list needn't tab back up. The
        // key's code, not its character: Alt+A types "å" on a Mac.
        // A field keeps its keys: Option+A is how a Mac types "å" into a name.
        function jumpToActions(event: KeyboardEvent) {
            if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyA' || isTyping(event.target))
                return;

            event.preventDefault();
            actionsRef.current?.querySelector<HTMLElement>('button')?.focus(SHOW_RING);
        }

        window.addEventListener('keydown', jumpToActions);

        return () => window.removeEventListener('keydown', jumpToActions);
    }, []);

    useEffect(() => {
        // On a phone the bar wraps to two or three lines, so the toast above it and the page's foot (its spacer) read its
        // real height. It is set on those alone: set on <html>, it would restyle every row of a long table.
        // shortcut: an anchor that remounts (the phone drawer closing) falls back to 6rem until the bar resizes again.
        // From md the bar sticks under the header, so the page's scroll padding (not inherited, so no restyle) keeps a
        // row the arrow keys or Tab bring into view clear of it, however many lines large text gives it.
        const bar = barRef.current;
        const root = document.documentElement.style;
        const anchors = () => document.querySelectorAll<HTMLElement>('.toast-anchor, .bottom-bar-spacer');
        const observer = new ResizeObserver(([entry]) => {
            const height = entry?.borderBoxSize[0]?.blockSize ?? 0;

            for (const anchor of anchors())
                anchor.style.setProperty('--bottom-bar-height', `${height}px`);

            root.scrollPaddingTop = matchMedia('(width >= 48rem)').matches ? `calc(${height}px + 0.5rem)` : '';
        });

        if (bar)
            observer.observe(bar);

        return () => {
            observer.disconnect();
            root.scrollPaddingTop = '';

            for (const anchor of anchors())
                anchor.style.removeProperty('--bottom-bar-height');
        };
    }, []);

    return (
        // A container, so the label and actions fit what room the bar has, whatever the window or text size.
        <div
            ref={barRef}
            data-bottom-bar
            className="@container flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 rounded-control bg-ink px-3 py-1 text-ground max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:rounded-none max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
            <span className="flex min-w-0 items-center gap-3">
                {/* An ×, not a box: the list head's select-all box sits just below, and this one only ever clears. Its
                    hover pad hangs past it, so it takes a box's room. */}
                <button type="button" title="Clear the Selection" onClick={onClear} className="on-ink-button -mx-1 grid size-7 place-items-center rounded-control hover:bg-ground/10 max-md:hidden pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:-inset-2">
                    <Icon name="close" size="inline" />
                    <span className="sr-only">Clear the Selection</span>
                </button>
                {/* A narrow bar says "2 selected"; a wide one's label never pushes the actions onto a second line, so a long
                    category name ends in an ellipsis (beside the search's chip, sooner). Select all is the list head's box. */}
                <span className={`truncate font-bold @max-[48rem]:hidden ${filtered ? 'max-w-[calc(100cqw-43rem)]' : 'max-w-[calc(100cqw-35.5rem)]'}`} title={selectionLabel(summary)}>
                    {selectionLabel(summary)}
                </span>
                <span className="font-bold whitespace-nowrap @min-[48rem]:hidden">{(summary.categories.length + summary.feeds.length).toLocaleString('en')} selected</span>
            </span>
            {/* A phone's Pin and Clear end the count's line, which has room for them, so the actions keep to one line and
                Clear is never pushed off the fixed bar. */}
            <span className="ml-auto flex items-center gap-2 md:hidden">
                {(summary.kind === 'categories' || (summary.kind === 'feeds' && !batchLimitHint(summary))) && <PinButton label={props.pinLabel} onPin={props.onPin} />}
                <button type="button" onClick={onClear} className={ON_INK_LINK}>
                    Clear
                </button>
            </span>
            {/* From md the search and the hint share what room is left (from nothing, so they never wrap the bar). The chip
                ends in an ellipsis (all of it in its label); a hint is whole or absent, never cut: one that doesn't fit
                wraps onto a clipped second line, still read out (Delete's dialog says it too). */}
            {zone && (
                <span className="flex min-w-0 items-center gap-3 max-md:w-full md:flex-1 md:basis-0">
                    {filtered && (
                        <button
                            type="button"
                            aria-label={filtered.label}
                            title={filtered.label}
                            onClick={onClearFiltered}
                            className="on-ink-button flex h-7 max-w-[45%] min-w-[6.5rem] flex-none items-center gap-1 rounded-control border border-ground/50 px-2.5 text-meta font-semibold max-md:hidden pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2 @max-[41rem]:hidden"
                        >
                            <span className="truncate">{filtered.text}</span>
                            <Icon name="close" size="inline" className="flex-none" />
                        </button>
                    )}
                    {hint(props) && (
                        <span className="flex min-w-0 flex-1 flex-wrap text-meta text-ground/80 md:h-[1lh] md:overflow-hidden">
                            <span aria-hidden="true" className="h-[1lh] w-0 max-md:hidden" />
                            <span className="md:flex-none md:whitespace-nowrap">{hint(props)}</span>
                        </span>
                    )}
                </span>
            )}
            {/* Phones give the actions a line of their own, in equal widths, after the hint so it's read before them; at
                large text the line scrolls sideways, fading at its end so more reads as there, rather than stacking each action
                until the bar fills the screen. From md,
                one too narrow for them all (the largest text) wraps rather than run off the bar. */}
            <span
                ref={actionsRef}
                aria-keyshortcuts="Alt+A"
                className="flex max-w-full flex-wrap items-center gap-2 max-md:w-full md:ml-auto md:justify-end max-md:[&>button]:flex-1 max-md:[&>button]:justify-center max-md:@max-[17rem]:-my-1 max-md:@max-[17rem]:flex-nowrap max-md:@max-[17rem]:overflow-x-auto max-md:@max-[17rem]:py-1 max-md:@max-[17rem]:pr-8 max-md:@max-[17rem]:[mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] max-md:@max-[17rem]:[&>button]:flex-none"
            >
                {actions(props)}
                <button type="button" onClick={onClear} className={`${ON_INK_LINK} max-md:hidden @max-[48rem]:hidden`}>
                    Clear
                </button>
            </span>
        </div>
    );
}

function isTyping(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && (target.isContentEditable || target.matches('textarea, select, input:not([type="checkbox"], [type="radio"])'));
}

function hint({ summary, feedsByCategory }: SelectionBarProps): string | null {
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
                { kind: 'item', key: 'new', icon: 'add-feed', label: 'New Category…', onSelect: onMoveToNew },
            ];

            return (
                <>
                    {/* On a phone as wide as the buttons beside it. */}
                    <span data-tour="move-to" className="flex max-md:flex-1 max-md:@max-[17rem]:flex-none max-md:[&>button]:flex-1 max-md:[&>button]:justify-center">
                        <RowActions
                            label={`Move ${plural(summary.feeds.length, 'feed', 'feeds')} to`}
                            groups={[moves]}
                            trigger={{
                                content: (
                                    <>
                                        Move To
                                        <Icon name="expand" size="inline" />
                                    </>
                                ),
                                className: `${ON_INK_BUTTON} bg-ground text-ink hover:bg-ground-2`,
                            }}
                        />
                    </span>
                    <LayoutMenu label={`Layout for ${plural(summary.feeds.length, 'feed', 'feeds')}`} parent="their category" onLayout={onLayout} />
                    <PinButton label={pinLabel} onPin={onPin} className="max-md:hidden" />
                    <button type="button" aria-haspopup="dialog" onClick={onUnsubscribe} className={`${ON_INK_BUTTON} border-[1.5px] border-error-inverse text-error-inverse hover:bg-ground/10`}>
                        Unsubscribe…
                    </button>
                </>
            );
        }
        case 'categories':
            return (
                <>
                    <LayoutMenu label={`Layout for ${plural(summary.categories.length, 'category', 'categories')}`} parent={HOME_NAME} onLayout={onLayout} />
                    <PinButton label={pinLabel} onPin={onPin} className="max-md:hidden" />
                    {/* The label counts them, so the button stays one word wide (its name says how many). */}
                    <button type="button" aria-haspopup="dialog" onClick={onDelete} className={`${ON_INK_BUTTON} border-[1.5px] border-error-inverse whitespace-nowrap text-error-inverse hover:bg-ground/10`}>
                        <span>
                            Delete<span className="sr-only"> {plural(summary.categories.length, 'category', 'categories')}</span>…
                        </span>
                    </button>
                </>
            );
        default:
            return null;
    }
}

// Pin, or Unpin once every picked row is pinned.
function PinButton({ label, onPin, className = '' }: { label: 'Pin' | 'Unpin'; onPin: () => void; className?: string }) {
    return (
        <button type="button" onClick={onPin} title={label} className={`${ON_INK_BUTTON} bg-ground text-ink hover:bg-ground-2 ${className}`}>
            <Icon name={label === 'Pin' ? 'pin' : 'unpin'} size="inline" />
            <span className={NARROW_WORD}>{label}</span>
        </button>
    );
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
            triggerTitle="Layout"
            trigger={{
                content: (
                    <>
                        <Icon name="layout-list" size="inline" className="hidden md:@max-[48rem]:inline-block max-md:@max-[17rem]:inline-block" />
                        <span className={NARROW_WORD}>Layout</span>
                        <Icon name="expand" size="inline" />
                    </>
                ),
                className: `${ON_INK_BUTTON} bg-ground text-ink hover:bg-ground-2`,
            }}
        />
    );
}
