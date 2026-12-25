// A sidebar row. The current one is tinted, bold, barred and aria-current, so the place never rests on colour alone;
// names keep to one line, cut with … (LABEL_CLASSES), the whole name in the row's tooltip and read out whole.

import type { Route } from 'next';
import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import Link from 'next/link';
import type { KeyboardEvent, ReactNode } from 'react';
import { HEALTH_LOOKS } from '@/components/ui/health-mark';
import { Icon } from '@/components/ui/icon';
import { formatCount, type ShellCategory } from './nav-entries';

interface NavRowProps {
    href: Route;
    label: string;
    lead: ReactNode;
    color: string;
    isCurrent: boolean;
    // A section row is the area you are in ("true"); a category or All Items row is the page itself.
    ariaCurrent?: 'page' | 'true';
    count?: number | null;
    // The counts couldn't be read: "?" stands in the count's place.
    isCountLost?: boolean;
    menu?: ReactNode;
    onRename?: () => void;
    // A change just made ("Saved", "Filed", "Added"): for a moment a check stands in the count's place, at the count's width
    // so the name never rewraps, with the word as its tooltip (screen readers hear the change announced).
    saved?: string;
    // A dropped feed's Undo (RowUndo), in the count's place for the undo window; "⋯" waits until it's gone.
    undo?: ReactNode;
    // A broken feed's mark, or a folded category's for its broken feeds: a warning icon, its words read out and in the tooltip.
    health?: ShellCategory['health'];
    // In a list with one tab stop (the category list), whether this row is it.
    isTabStop?: boolean;
    onFocus?: () => void;
    inset?: RowInset;
    toggle?: ReactNode;
    // A category that unfolds: whether its feeds show (→ and ← on the row open and close it).
    isExpanded?: boolean;
    // Its part in a drag, inside the drag area.
    drag?: RowDrag;
    // More keys the row answers to (Alt+ArrowUp Alt+ArrowDown where it can move).
    shortcuts?: string;
}

export interface RowDrag {
    // The drag's listeners, for the link; none where the row can't be dragged (it may still take a dropped feed).
    listeners?: DraggableSyntheticListeners;
    // False where a drag only explains why the row can't move (a category under another sort): no grip offers it.
    hasGrip?: boolean;
    // The row being carried, or the category a dragged feed would land on.
    state?: 'source' | 'target';
}

// `row`: lead at the start. `folder`: a chevron first, then the lead. `nested`: a feed under a category, its tile under
// the category's name.
export type RowInset = 'row' | 'folder' | 'nested';

// In a narrow list (a phone with large text, measured in rem by the list's container), a feed steps in only to the
// category's dot and keeps a tighter gap, so its name keeps room for whole words.
const INSET_PADDING: Record<RowInset, string> = { row: 'pl-3', folder: 'pl-10', nested: 'pl-16 @max-[17rem]:pl-10 @max-[17rem]:gap-2' };

// Where the grip shows: just outside a row (in the sidebar's padding, clear of the current row's bar); a feed's in its
// category's chevron column, so the step in reads at a glance.
const GRIP_PLACE: Record<RowInset, string> = { row: '-left-2.5 w-3', folder: '-left-2.5 w-3', nested: 'left-3 w-6' };

// One line, so every row is one height; a long name ends in … and the row's title (its tooltip) holds the whole one. In
// a narrow list, where the name stacks over the count, it is held to the row's width.
const LABEL_CLASSES = 'min-w-0 truncate leading-[max(1.5rem,1.35em)] @max-[19rem]:max-w-full';

// The name and what follows it (the count, "Saved"): side by side, or in a narrow list (a small phone, or large text)
// the count under the name, so the name has the line to itself.
const NAME_AND_COUNT = 'flex min-w-0 flex-1 items-start gap-3 @max-[19rem]:flex-col @max-[19rem]:gap-0.5';

const SLOT = 'absolute top-0 grid h-11 place-items-center lg:h-10 pointer-coarse:h-11';

// While its row is dragged, the place it left is an empty slot in the Lemon wash with a 2px ink-dashed edge (the chip
// carries its name), so no faded text is left behind to read; Pinned's drop slot looks the same.
export const DRAG_SLOT = 'rounded-toggle bg-lemon-wash outline-dashed outline-2 -outline-offset-2 outline-ink';

export function NavRow(props: NavRowProps) {
    const { href, label, lead, color, isCurrent, ariaCurrent = 'page', count, isCountLost = false, menu, onRename, saved, undo, health, isTabStop = true, onFocus } = props;
    const { inset = 'row', toggle, isExpanded, drag, shortcuts } = props;
    const listeners = drag?.listeners;
    const isDropTarget = drag?.state === 'target';
    const shownCount = isCountLost ? '?' : formatCount(count);

    const stateClasses = rowState(isCurrent, isDropTarget);
    const menuRoomClasses = menu ? 'pointer-coarse:pr-12' : '';
    // A row held to be moved on a touch screen selects no text and opens no link preview.
    const dragClasses = listeners ? 'select-none [-webkit-touch-callout:none]' : '';
    const linkClasses = `relative flex min-h-11 items-start gap-3 rounded-toggle py-2.5 pr-3 text-ui transition-colors duration-150 lg:min-h-10 lg:py-2 pointer-coarse:min-h-11 pointer-coarse:py-2.5 ${INSET_PADDING[inset]} ${menuRoomClasses} ${dragClasses} ${stateClasses}`;
    const keys = [menu ? (onRename ? 'F2 Shift+F10' : 'Shift+F10') : '', shortcuts ?? ''].join(' ').trim();

    // With a mouse, the menu takes the count's place while the row is hovered or its menu is open (or "⋯" itself has
    // focus). Keyboard focus on the row keeps the count, the number being decided on: Shift+F10 opens the menu.
    const countToneClasses = isCountLost ? 'shadow-none outline-[1.5px] -outline-offset-[1.5px] outline-meta outline-dashed text-ink-2' : isCurrent ? 'bg-workspace text-ink' : 'bg-ink/8 text-ink-2';
    const countHidingClasses = menu
        ? 'pointer-fine:group-hover/row:invisible pointer-fine:group-has-[:popover-open]/row:invisible pointer-fine:group-has-[.row-menu-trigger:focus-visible]/row:invisible'
        : '';
    // The pointer is on a row just saved or filed onto, so for that moment "⋯" waits for a hover or focus of its own,
    // and "Saved" or "Filed" shows.
    const menuRevealClasses = saved
        ? 'pointer-fine:hover:opacity-100 pointer-fine:focus-within:opacity-100'
        : 'pointer-fine:group-hover/row:opacity-100 pointer-fine:focus-within:opacity-100';
    const savedHidingClasses = menu
        ? 'pointer-fine:group-has-[.row-menu-trigger:hover]/row:invisible pointer-fine:group-has-[.row-menu-trigger:focus-visible]/row:invisible pointer-fine:group-has-[:popover-open]/row:invisible'
        : '';
    // A fixed width, so the counts line up down the list.
    const countClasses = `relative ml-auto min-w-11 flex-none rounded-full @max-[19rem]:ml-0 px-2 text-center font-display text-meta leading-[max(1.5rem,1.35em)] font-semibold ${saved ? 'text-ink-2' : countToneClasses} ${saved ? savedHidingClasses : countHidingClasses}`;
    const savedCheck = saved && (
        <span aria-hidden="true" title={saved} className="absolute inset-0 flex items-center justify-center">
            <Icon name="mark-read" size="inline" />
        </span>
    );

    const link = (
        <Link
            href={href}
            aria-current={isCurrent ? ariaCurrent : undefined}
            title={health ? `${label} · ${health.label}` : label}
            data-row-link
            tabIndex={isTabStop ? undefined : -1}
            onFocus={onFocus}
            aria-keyshortcuts={keys || undefined}
            aria-expanded={isExpanded}
            onKeyDown={menu ? (event) => handleF2(event, onRename) : undefined}
            className={linkClasses}
            style={isCurrent || isDropTarget ? { '--row-field': color } : undefined}
            data-lemon={color === 'var(--color-field-lemon)' || undefined}
            {...listeners}
        >
            {isCurrent && <span aria-hidden="true" className="nav-marker absolute inset-y-2 left-0 w-1 rounded-full" />}
            <span className="flex h-[max(1.5rem,1.35em)] flex-none items-center">{lead}</span>
            <span className={NAME_AND_COUNT}>
                {/* The mark stays beside the name, in a narrow list too, where the count drops under them. */}
                <span className="flex min-w-0 max-w-full items-start gap-1.5">
                    <span className={LABEL_CLASSES}>{label}</span>
                    {health && (
                        <>
                            <span data-health={health.state} className={`flex h-[max(1.5rem,1.35em)] flex-none items-center ${HEALTH_LOOKS[health.state].tone}`}>
                                <Icon name={HEALTH_LOOKS[health.state].icon} size="inline" />
                            </span>
                            <span className="sr-only">, {health.label}</span>
                        </>
                    )}
                </span>
                {/* With a mouse and no count, room for the menu, so a long name ends before it rather than under it; a change's
                    check shows there too. At 0, in a narrow list, the count's line under the name stays, so the row's height
                    never hangs on its count. shortcut: on touch, a row with no count makes room for the check (its name can
                    rewrap for 2 s); reserve the room on touch too if that shows. */}
                {!shownCount && (menu || saved || count === 0) && (
                    <span
                        aria-hidden="true"
                        className={`relative ml-auto h-[max(1.5rem,1.35em)] w-7 flex-none text-ink-2 @max-[19rem]:ml-0 lg:w-4 ${saved ? savedHidingClasses : `hidden ${menu ? 'pointer-fine:block' : ''} ${count === 0 ? '@max-[19rem]:block' : ''}`}`}
                    >
                        {savedCheck}
                    </span>
                )}
                {shownCount && (
                    <span className={countClasses}>
                        {/* The digits hide behind a change's check; screen readers still hear the count. Keyed by the number, so a new
                            one rolls up into place (count-roll). */}
                        <span key={shownCount} aria-hidden="true" className={`count-roll ${saved ? 'invisible' : ''}`}>
                            {shownCount}
                        </span>
                        <span className="sr-only">{isCountLost ? 'unread count didn’t load' : `${shownCount} unread`}</span>
                        {savedCheck}
                    </span>
                )}
            </span>
        </Link>
    );

    if (!menu && !toggle && !listeners && !undo)
        return link;

    return (
        <div className={`group/row relative ${drag?.state === 'source' ? `${DRAG_SLOT} *:invisible` : ''}`}>
            {link}
            {/* On touch the chevron's target reaches from the row's edge to the dot (40px); its icon stays put. */}
            {toggle && <div className={`${SLOT} left-3 w-6 pointer-coarse:left-0 pointer-coarse:w-10`}>{toggle}</div>}
            {listeners && drag?.hasGrip !== false && (
                // Only a sign: a press on it lands on the link beneath, which the drag is on.
                <span
                    aria-hidden="true"
                    className={`${SLOT} ${GRIP_PLACE[inset]} pointer-events-none text-ink-2 opacity-0 transition-opacity duration-150 group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:hidden`}
                >
                    <Icon name="reorder" size="inline" />
                </span>
            )}
            {undo ? (
                <div className="absolute top-0 right-1 flex h-11 items-center lg:h-10">{undo}</div>
            ) : (
                menu && (
                    <div className={`absolute top-0 right-1 flex h-11 items-center lg:h-10 pointer-fine:opacity-0 pointer-fine:group-has-[:popover-open]/row:opacity-100 ${menuRevealClasses}`}>
                        {menu}
                    </div>
                )
            )}
        </div>
    );
}

// Current: tinted in its field, bold. A drop target for a dragged feed: the same tint with an ink ring (`nav-drop`).
function rowState(isCurrent: boolean, isDropTarget: boolean): string {
    if (isDropTarget)
        return `nav-drop text-ink ${isCurrent ? 'font-bold' : 'font-medium'}`;

    return isCurrent ? 'nav-current font-bold text-ink' : 'font-medium text-ink-2 hover:bg-ink/6 hover:text-ink';
}

function handleF2(event: KeyboardEvent<HTMLAnchorElement>, onRename: (() => void) | undefined) {
    if (event.key !== 'F2')
        return;

    event.preventDefault();

    if (onRename) {
        onRename();

        return;
    }

    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('.row-menu-trigger')?.click();
}

// The hairline keeps pale fields visible.
export function FieldDot({ color }: { color: string }) {
    return <span aria-hidden="true" className="field-dot fill-edge mx-[3px] size-3 flex-none rounded-full" style={{ background: color }} />;
}
