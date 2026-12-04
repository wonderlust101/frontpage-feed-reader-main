// The current row is tinted, bold, barred and aria-current, so the place never rests on color alone. Its `menu` sits
// beside the link; F2 calls `onRename`, or else opens it. "Saved" shows where the count goes. Names wrap rather than
// being cut (see LABEL_CLASSES), so long names that start alike stay apart; lead, count and menu keep to the first
// line, or in a narrow list the count goes under the name.
// A category that unfolds has its chevron (`toggle`) before its dot, and its feeds sit one step in (`inset`). A row
// that can be arranged takes its `drag` on the link, so the whole row picks it up; with a mouse a grip shows on hover
// to say so, just outside the row, clear of the current row's bar. A touch screen draws no grip: a row is pressed and
// held to move (the sort menu says so), and the row keeps its width for the name.

import type { Route } from 'next';
import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import Link from 'next/link';
import type { KeyboardEvent, ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { formatCount } from './nav-entries';

interface NavRowProps {
    href: Route;
    label: string;
    lead: ReactNode;
    color: string;
    isCurrent: boolean;
    // A section row is the area you are in ("true"); a category or All items row is the page itself.
    ariaCurrent?: 'page' | 'true';
    count?: number | null;
    menu?: ReactNode;
    onRename?: () => void;
    // A change just made, as the word the row shows for a moment in the count's place ("Saved", "Filed").
    saved?: string;
    // In a list with one tab stop (the category list), whether this row is it.
    isTabStop?: boolean;
    onFocus?: () => void;
    inset?: RowInset;
    toggle?: ReactNode;
    // A category that unfolds: whether its feeds show (→ and ← on the row open and close it).
    isExpanded?: boolean;
    // Where the row can be dragged: the drag's listeners, for the link.
    drag?: DraggableSyntheticListeners;
    // False where a drag only explains why the row can't move (a category under another sort): no grip offers it.
    hasGrip?: boolean;
    // More keys the row answers to (Alt+ArrowUp Alt+ArrowDown where it can move).
    shortcuts?: string;
    // A feed dragged over this category would land here; or this row is the one being dragged.
    isDropTarget?: boolean;
    isDragSource?: boolean;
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

// Up to four lines, room for a category's longest name (50 characters) wherever the list is drawn (a touch tablet's
// drawer keeps room for "⋯" beside the count too), so two that start alike stay apart; six in a narrow list (large text
// on a phone). Words wrap whole; only one too long for the line breaks (in a narrow list, where the name stacks over the
// count, it is held to the row's width). A feed's long title is still cut, at four.
const LABEL_CLASSES =
    'line-clamp-4 min-w-0 leading-6 [overflow-wrap:break-word] [text-wrap:pretty] @max-[17rem]:line-clamp-6 @max-[19rem]:max-w-full';

// The name and what follows it (the count, "Saved"): side by side, or in a narrow list (a small phone, or large text)
// the count under the name, so the name has the line to itself.
const NAME_AND_COUNT = 'flex min-w-0 flex-1 items-start gap-3 @max-[19rem]:flex-col @max-[19rem]:gap-0.5';

const SLOT = 'absolute top-0 grid h-11 place-items-center lg:h-10 pointer-coarse:h-11';

// While its row is dragged, the place it left is an empty dashed slot (the chip carries its name), so no faded text is
// left behind to read.
export const DRAG_SLOT = 'rounded-toggle outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-control-edge';

export function NavRow(props: NavRowProps) {
    const { href, label, lead, color, isCurrent, ariaCurrent = 'page', count, menu, onRename, saved, isTabStop = true, onFocus } = props;
    const { inset = 'row', toggle, isExpanded, drag, hasGrip = true, shortcuts, isDropTarget = false, isDragSource = false } = props;
    const shownCount = saved ? null : formatCount(count);

    const stateClasses = rowState(isCurrent, isDropTarget);
    const menuRoomClasses = menu ? 'pointer-coarse:pr-12' : '';
    // A row held to be moved on a touch screen selects no text and opens no link preview.
    const dragClasses = drag ? 'select-none [-webkit-touch-callout:none]' : '';
    const linkClasses = `relative flex min-h-11 items-start gap-3 rounded-toggle py-2.5 pr-3 text-ui transition-colors duration-150 lg:min-h-10 lg:py-2 pointer-coarse:min-h-11 pointer-coarse:py-2.5 ${INSET_PADDING[inset]} ${menuRoomClasses} ${dragClasses} ${stateClasses}`;
    const keys = [menu ? (onRename ? 'F2 Shift+F10' : 'Shift+F10') : '', shortcuts ?? ''].join(' ').trim();

    // With a mouse, the menu takes the count's place while the row is hovered or its menu is open (or "⋯" itself has
    // focus). Keyboard focus on the row keeps the count, the number being decided on: Shift+F10 opens the menu.
    const countToneClasses = isCurrent ? 'bg-ink text-ground' : 'bg-ink/8 text-ink-2';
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
    const countClasses = `ml-auto flex-none rounded-full @max-[19rem]:ml-0 px-2 font-display text-meta leading-6 font-semibold ${countToneClasses} ${countHidingClasses}`;

    const link = (
        <Link
            href={href}
            aria-current={isCurrent ? ariaCurrent : undefined}
            title={label}
            data-row-link
            tabIndex={isTabStop ? undefined : -1}
            onFocus={onFocus}
            aria-keyshortcuts={keys || undefined}
            aria-expanded={isExpanded}
            onKeyDown={menu ? (event) => handleF2(event, onRename) : undefined}
            className={linkClasses}
            style={isCurrent || isDropTarget ? { '--row-field': color } : undefined}
            {...drag}
        >
            {isCurrent && <span aria-hidden="true" className="nav-marker absolute inset-y-2 left-0 w-[3px] rounded-full" />}
            <span className="flex h-6 flex-none items-center">{lead}</span>
            <span className={NAME_AND_COUNT}>
                <span className={LABEL_CLASSES}>{label}</span>
                {/* With a mouse and no count, room for the menu, so a long name ends before it rather than under it. */}
                {menu && !shownCount && !saved && <span aria-hidden="true" className="ml-auto hidden w-7 flex-none pointer-fine:block lg:w-4" />}
                {saved && (
                    <span aria-hidden="true" className={`ml-auto flex h-6 flex-none items-center gap-1 text-meta font-medium text-ink-2 @max-[19rem]:ml-0 ${savedHidingClasses}`}>
                        <Icon name="mark-read" size="inline" />
                        {saved}
                    </span>
                )}
                {shownCount && (
                    <span className={countClasses}>
                        {shownCount}
                        <span className="sr-only"> unread</span>
                    </span>
                )}
            </span>
        </Link>
    );

    if (!menu && !toggle && !drag)
        return link;

    return (
        <div className={`group/row relative ${isDragSource ? `${DRAG_SLOT} *:invisible` : ''}`}>
            {link}
            {/* On touch the chevron's target reaches from the row's edge to the dot (40px); its icon stays put. */}
            {toggle && <div className={`${SLOT} left-3 w-6 pointer-coarse:left-0 pointer-coarse:w-10`}>{toggle}</div>}
            {drag && hasGrip && (
                // Only a sign: a press on it lands on the link beneath, which the drag is on.
                <span
                    aria-hidden="true"
                    className={`${SLOT} ${GRIP_PLACE[inset]} pointer-events-none text-ink-2 opacity-0 transition-opacity duration-150 group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:hidden`}
                >
                    <Icon name="reorder" size="inline" />
                </span>
            )}
            {menu && (
                <div className={`absolute top-0 right-1 flex h-11 items-center lg:h-10 pointer-fine:opacity-0 pointer-fine:group-has-[:popover-open]/row:opacity-100 ${menuRevealClasses}`}>
                    {menu}
                </div>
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

// A feed's letter on its category's field, in a row's lead, where a category shows its dot. It takes the dot's 18px, so a
// pinned feed's name starts where a pinned category's does.
export function FeedTile({ initial, color }: { initial: string; color: string }) {
    return (
        <span aria-hidden="true" className="fill-edge -mx-px grid size-5 flex-none place-items-center rounded-tag font-display text-meta leading-none font-bold text-on-field" style={{ background: color }}>
            {initial}
        </span>
    );
}

// The hairline keeps pale fields visible.
export function FieldDot({ color }: { color: string }) {
    return <span aria-hidden="true" className="field-dot fill-edge mx-[3px] size-3 flex-none rounded-full" style={{ background: color }} />;
}
