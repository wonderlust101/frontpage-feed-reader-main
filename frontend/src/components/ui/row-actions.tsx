'use client';

// A row's "⋯" menu, with submenus and a colour panel opening in place: a popover beside the row with a mouse, a bottom
// sheet on touch, so the two never drift apart. Arrows, Home and End move through it; → opens a submenu, ← leaves it.

import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Icon, type IconName } from '@/components/ui/icon';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { PopoverMenu } from './popover-menu';
import { RowChoices } from './row-choices';

// `lead` draws something other than an icon before the label (a category's dot).
interface ActionBase { key: string; label: string; icon?: IconName; lead?: ReactNode }

type ItemAction = ActionBase & {
    kind: 'item';
    onSelect: () => void;
    // Shown as a key hint where the shortcut works (F2 on a sidebar row).
    shortcut?: string;
    tone?: 'danger';
    // Still listed, so the menu keeps its shape (Move up on the first row), but does nothing.
    disabled?: boolean;
    // It asks first, in a dialog ("Delete category…").
    opensDialog?: boolean;
    // A radio-like item among choices or in a submenu: the current choice.
    current?: boolean;
    // A quiet second line, read as the item's description ("Drag a row to move it").
    hint?: ReactNode;
};

export type RowAction =
    | ItemAction
    // A page in the app, or (`external`) any address, which opens in a new tab.
    | (ActionBase & { kind: 'link'; href: Route; external?: false })
    // `onOpen`: what opening it also does (reading the article it leads to). `site`: where it goes, on a second line.
    | (ActionBase & { kind: 'link'; href: string; external: true; onOpen?: () => void; site?: string })
    | (ActionBase & { kind: 'submenu'; items: RowAction[] })
    // Choices inline under their label, in a popover or a sheet.
    | (ActionBase & { kind: 'choices'; items: ItemAction[] })
    // `name`: what the menu is called while the panel shows (its heading), where it isn't a list of actions.
    | (ActionBase & { kind: 'panel'; aside?: ReactNode; name?: string; render: (close: () => void) => ReactNode })
    // A rule inside a submenu's list, where its items fall into groups (Move to category › as the sidebar groups them).
    | { kind: 'separator'; key: string };

// Reorder ›'s items, the same for a category and a pinned row: Move up and down (with their Alt keycaps where the row
// answers to them), to top and to bottom, dimmed where the row can't go.
export interface RowMoves { onMove: (move: 'up' | 'down' | 'top' | 'bottom') => void; first: boolean; last: boolean }

export function moveActions(reorder: RowMoves, showsKeys: boolean): RowAction[] {
    return [
        { kind: 'item', key: 'up', icon: 'move-up', label: 'Move up', shortcut: showsKeys ? 'Alt+ArrowUp' : undefined, disabled: reorder.first, onSelect: () => reorder.onMove('up') },
        { kind: 'item', key: 'down', icon: 'move-down', label: 'Move down', shortcut: showsKeys ? 'Alt+ArrowDown' : undefined, disabled: reorder.last, onSelect: () => reorder.onMove('down') },
        { kind: 'item', key: 'top', icon: 'move-top', label: 'Move to top', disabled: reorder.first, onSelect: () => reorder.onMove('top') },
        { kind: 'item', key: 'bottom', icon: 'move-bottom', label: 'Move to bottom', disabled: reorder.last, onSelect: () => reorder.onMove('bottom') },
    ];
}

interface RowActionsProps {
    // What the menu acts on, in its name: "Actions for Design".
    label: string;
    groups: RowAction[][];
    // -1 where the row is the tab stop and "⋯" opens from it (Shift+F10); focus coming back to "⋯" then goes to the row.
    triggerTabIndex?: number;
    triggerTitle?: string;
    // A submenu or panel to open straight on (a guest's colour grid, when it is all they can change).
    startOn?: string;
    // In place of "⋯": a labelled button ("Move to ▾"), whose own text names it.
    trigger?: { content: ReactNode; className: string };
    // The menu's name shown at its top, small, where the menu alone doesn't say what it does (a sort). A sheet always
    // shows its name as its title.
    showsLabel?: boolean;
    // The sheet's title on touch in place of the label, where "Actions for …" would push the name it acts on out.
    sheetTitle?: string;
}

const ITEM_CLASSES =
    'flex min-h-8 w-full items-center gap-2.5 rounded-toggle px-2.5 text-left text-ui font-medium transition-[scale,background-color] duration-150 ease-out hover:bg-ground-2 active:not-aria-disabled:scale-97 focus-visible:bg-ground-2 aria-disabled:cursor-not-allowed aria-disabled:text-muted aria-disabled:hover:bg-transparent pointer-coarse:min-h-11';

// Names wrap to a second line rather than being cut, so two long names that start alike stay apart. A choice's shows
// whole, however long ("Same as … (Media)"): it can't be chosen unread.
const ITEM_LABEL = 'line-clamp-2 min-w-0 flex-1 py-1 leading-snug [overflow-wrap:anywhere]';
const CHOICE_LABEL = 'min-w-0 flex-1 py-1 leading-snug [overflow-wrap:anywhere]';

// On touch "⋯" is always shown, down every row, so it steps back to the meta tone and the counts lead.
const TRIGGER_CLASSES =
    'row-menu-trigger grid size-11 place-items-center rounded-control text-ink-2 hover:bg-ink/8 hover:text-ink lg:size-8 pointer-coarse:size-11 pointer-coarse:text-muted [&:has(+:popover-open)]:text-ink [&:has(+:popover-open)]:shadow-[inset_0_0_0_1.5px_var(--color-ink)]';

const COARSE_POINTER = '(pointer: coarse)';

export function RowActions({ label, groups, triggerTabIndex, triggerTitle, startOn, trigger: customTrigger, showsLabel = false, sheetTitle }: RowActionsProps) {
    const isTouch = useMediaQuery(COARSE_POINTER, false);
    const [view, setView] = useState(startOn ?? 'menu');
    const [isOpen, setIsOpen] = useState(false);
    const hintId = useId();
    const bodyRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    // On a touch screen an item's action waits for the sheet to close, or the focus it hands back would take the focus
    // the action moves (to a rename field, or a dialog).
    const pendingAction = useRef<(() => void) | null>(null);
    // The step just left by going back, whose item in the first step takes focus again (WAI-ARIA menu pattern).
    const leftStep = useRef<string | null>(null);

    useEffect(() => {
        // Focus lands on the chosen option (a colour, a submenu's choice), or else the first item, whenever the menu opens or
        // changes step. The first list always opens on its first item, as a menu does, whatever it has checked.
        if (!isOpen)
            return;

        const body = bodyRef.current;
        const opener = leftStep.current ? body?.querySelector<HTMLElement>(`[data-opens="${window.CSS.escape(leftStep.current)}"]`) : null;
        const chosen = view === 'menu' ? null : body?.querySelector<HTMLElement>('input:checked, [aria-checked="true"]');
        const target = chosen ?? body?.querySelector<HTMLElement>('[role="menuitem"], [role="menuitemradio"], input, button');

        leftStep.current = null;
        (opener ?? target)?.focus();
    }, [isOpen, view]);

    const nested = groups.flat().flatMap((action) => (action.kind === 'submenu' ? [action, ...action.items] : [action]));
    const step = nested.find((action) => action.key === view && (action.kind === 'submenu' || action.kind === 'panel'));

    // Escape in a later step (Reorder ›, the colour grid) goes back to the first, as ← does; in the first it closes.
    function backOnEscape(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key !== 'Escape' || view === (startOn ?? 'menu'))
            return;

        event.preventDefault();
        event.stopPropagation();
        goBack();
    }

    function goBack() {
        leftStep.current = view;
        setView('menu');
    }

    function handleOpenChange(open: boolean) {
        setIsOpen(open);

        if (open)
            return;

        setView(startOn ?? 'menu');
        returnToRow(bodyRef.current?.closest('[popover]')?.previousElementSibling ?? null);
    }

    // "⋯" has no tab stop, so focus the browser hands back to it goes to its row instead.
    function returnToRow(trigger: Element | null) {
        if (triggerTabIndex === -1 && trigger && document.activeElement === trigger)
            trigger.closest('li')?.querySelector<HTMLElement>('a[data-row-link]')?.focus();
    }

    function afterSheetClosed() {
        const action = pendingAction.current;

        pendingAction.current = null;

        if (action) {
            const rowLink = () => triggerRef.current?.closest('li')?.querySelector<HTMLElement>('a[data-row-link]');

            // Focus waits on the row rather than "⋯", so a dialog the action opens (Delete…) hands it back there.
            if (triggerTabIndex === -1)
                rowLink()?.focus();

            action();
            // One that places no focus of its own (a reorder) can leave it nowhere once the row has moved in the list: it
            // goes back to the row, as the drawn change settles.
            requestAnimationFrame(() => {
                if (triggerTabIndex === -1 && document.activeElement === document.body)
                    rowLink()?.focus();
            });

            return;
        }

        returnToRow(triggerRef.current);
    }

    function close() {
        const popover = bodyRef.current?.closest<HTMLElement>('[popover]');

        if (popover) {
            popover.hidePopover();

            return;
        }

        handleOpenChange(false);
    }

    function select(action: Extract<RowAction, { kind: 'item' }>) {
        if (action.disabled)
            return;

        if (isTouch) {
            pendingAction.current = action.onSelect;
            close();

            return;
        }

        close();
        action.onSelect();
    }

    function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]'));
        const index = items.findIndex((item) => item === document.activeElement);
        const active = items[index];

        // Tab leaves the menu, as a menu does: it closes and the key carries on from "⋯", before or after it.
        if (event.key === 'Tab' && !isTouch) {
            event.currentTarget.closest('[popover]')?.previousElementSibling?.closest<HTMLElement>('button')?.focus();
            close();

            return;
        }

        if (event.key === 'ArrowRight' && active?.dataset.opens) {
            event.preventDefault();
            setView(active.dataset.opens);

            return;
        }

        if (event.key === 'ArrowLeft' && step?.kind === 'submenu' && !startOn) {
            event.preventDefault();
            goBack();

            return;
        }

        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];

        if (next === undefined || items.length === 0)
            return;

        event.preventDefault();
        items[(next + items.length) % items.length]?.focus();
    }

    function actionRow(action: RowAction) {
        if (action.kind === 'separator')
            return <div key={action.key} role="separator" className="mx-1 my-1 border-t border-edge" />;

        const lead = action.lead ?? (action.icon && <Icon name={action.icon} size="inline" />);

        switch (action.kind) {
            case 'item':
                return (
                    <button
                        key={action.key}
                        type="button"
                        role={action.current === undefined ? 'menuitem' : 'menuitemradio'}
                        aria-checked={action.current}
                        aria-disabled={action.disabled || undefined}
                        aria-haspopup={action.opensDialog ? 'dialog' : undefined}
                        aria-keyshortcuts={action.shortcut}
                        // With a hint, the label alone names the item; the hint describes it.
                        aria-label={action.hint ? action.label : undefined}
                        aria-describedby={action.hint ? `${hintId}${action.key}` : undefined}
                        onClick={() => select(action)}
                        className={`${ITEM_CLASSES} ${action.tone === 'danger' ? 'font-semibold text-error' : ''}`}
                    >
                        {lead}
                        {action.hint ? (
                            <span className="min-w-0 flex-1 py-1.5 leading-snug">
                                <span className="block">{action.label}</span>
                                <span id={`${hintId}${action.key}`} className="block text-meta font-normal text-muted">
                                    {action.hint}
                                </span>
                            </span>
                        ) : (
                            <span className={action.current === undefined ? ITEM_LABEL : CHOICE_LABEL}>{action.label}</span>
                        )}
                        {action.current && <Icon name="mark-read" size="inline" />}
                        {action.shortcut && (
                            <kbd className="rounded-tag border border-edge px-1.5 font-sans text-meta font-semibold whitespace-nowrap text-ink-2 pointer-coarse:hidden">
                                {keyLabel(action.shortcut)}
                            </kbd>
                        )}
                    </button>
                );
            case 'link':
                return action.external ? (
                    <a
                        key={action.key}
                        role="menuitem"
                        href={action.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                            action.onOpen?.();
                            close();
                        }}
                        // A middle click opens the tab too, but fires auxclick, not click; the menu stays open.
                        onAuxClick={(event) => event.button === 1 && action.onOpen?.()}
                        className={ITEM_CLASSES}
                    >
                        {lead}
                        {action.site ? (
                            <span className="min-w-0 flex-1 py-1.5 leading-snug">
                                <span className="block">{action.label}</span>
                                <span className="block text-meta font-normal text-ink-2 [overflow-wrap:anywhere]">{action.site}</span>
                            </span>
                        ) : (
                            <span className={ITEM_LABEL}>{action.label}</span>
                        )}
                        <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                ) : (
                    <Link key={action.key} role="menuitem" href={action.href} onClick={close} className={ITEM_CLASSES}>
                        {lead}
                        <span className={ITEM_LABEL}>{action.label}</span>
                    </Link>
                );
            case 'choices':
                // Inline, one press away: the sheet names the row ("Layout for Photos"), the popover needs only "Layout".
                return <RowChoices key={action.key} label={action.label}>{action.items.map(actionRow)}</RowChoices>;
            case 'submenu':
            case 'panel':
                return (
                    <button
                        key={action.key}
                        type="button"
                        role="menuitem"
                        aria-haspopup={action.kind === 'panel' ? 'dialog' : 'menu'}
                        data-opens={action.key}
                        onClick={() => setView(action.key)}
                        className={ITEM_CLASSES}
                    >
                        {lead}
                        <span className={ITEM_LABEL}>{action.label}</span>
                        {action.kind === 'panel' ? action.aside : <Icon name="next" size="inline" className="text-ink-2" />}
                    </button>
                );
        }
    }

    // The popover is the menu itself; in a sheet, the list inside the dialog is.
    function menuRole(name: string) {
        return isTouch ? { role: 'menu', 'aria-label': name } : {};
    }

    function stepBody() {
        // On touch a panel (the colour grid) has Back above it, as a submenu has; a popover goes back with ← or Escape.
        if (step?.kind === 'panel') {
            return (
                <>
                    {isTouch && !startOn && (
                        <>
                            <button type="button" onClick={goBack} className={`${ITEM_CLASSES} font-semibold`}>
                                <Icon name="back" size="inline" />
                                Back
                            </button>
                            <div role="separator" className="mx-1 my-1 border-t border-edge" />
                        </>
                    )}
                    <PanelStep render={step.render} close={close} />
                </>
            );
        }

        if (step?.kind === 'submenu') {
            return (
                <div {...menuRole(step.label)} className="flex flex-col" onKeyDown={moveFocus}>
                    {!startOn && (
                        <button type="button" role="menuitem" onClick={goBack} className={`${ITEM_CLASSES} font-semibold`}>
                            <Icon name="back" size="inline" />
                            Back
                        </button>
                    )}
                    {!startOn && <div role="separator" className="mx-1 my-1 border-t border-edge" />}
                    {step.items.map(actionRow)}
                </div>
            );
        }

        return (
            <div {...menuRole(label)} className="flex flex-col" onKeyDown={moveFocus}>
                {showsLabel && !isTouch && (
                    // The popover is already named by `label`; this only shows it.
                    <p aria-hidden="true" className="px-2.5 pt-1 pb-1.5 text-meta font-semibold text-muted">
                        {label}
                    </p>
                )}
                {groups
                    .filter((group) => group.length > 0)
                    .map((group, index) => (
                        <div key={group[0]?.key} className="flex flex-col">
                            {index > 0 && <div role="separator" className="mx-1 my-1 border-t border-edge" />}
                            {group.map(actionRow)}
                        </div>
                    ))}
            </div>
        );
    }

    const trigger = customTrigger?.content ?? (
        <>
            <Icon name="more" />
            <span className="sr-only">{label}</span>
        </>
    );
    const triggerClassName = customTrigger?.className ?? TRIGGER_CLASSES;

    const body = (
        // A list of items keeps the menu's width; a panel (the colour grid) takes its own, which the popover holds to the
        // screen, so none of it ends up out of view.
        <div ref={bodyRef} className={isTouch ? 'pt-1' : step?.kind === 'panel' ? 'w-max max-w-full' : 'w-60'} onKeyDown={backOnEscape}>
            {stepBody()}
        </div>
    );

    if (isTouch) {
        return (
            <>
                <button ref={triggerRef} type="button" tabIndex={triggerTabIndex} aria-haspopup="dialog" onClick={() => handleOpenChange(true)} className={triggerClassName}>
                    {trigger}
                </button>
                <BottomSheet open={isOpen} title={(step?.kind === 'panel' && step.name) || sheetTitle || label} onClose={() => handleOpenChange(false)} onClosed={afterSheetClosed}>
                    {isOpen && body}
                </BottomSheet>
            </>
        );
    }

    return (
        <PopoverMenu
            label={(step?.kind === 'panel' && step.name) || label}
            placement="row-menu"
            role={step?.kind === 'panel' ? 'dialog' : 'menu'}
            onOpenChange={handleOpenChange}
            triggerTitle={triggerTitle}
            triggerTabIndex={triggerTabIndex}
            trigger={trigger}
            triggerClassName={triggerClassName}
        >
            {/* Drawn only while open: a long list would otherwise carry every row's menu, hidden. */}
            {isOpen && body}
        </PopoverMenu>
    );
}

// A panel draws itself, given the way to close the menu.
function PanelStep({ render, close }: { render: (close: () => void) => ReactNode; close: () => void }) {
    return render(close);
}

// A shortcut as aria-keyshortcuts names it ("Alt+ArrowUp"), as a reader reads it ("Alt ↑").
function keyLabel(shortcut: string): string {
    return shortcut.replace('ArrowUp', '↑').replace('ArrowDown', '↓').replaceAll('+', ' ');
}
