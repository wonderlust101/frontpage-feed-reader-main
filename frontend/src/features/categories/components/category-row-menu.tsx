'use client';

// A row's "⋯": a menu of Rename (F2), Change color and Delete category…, kept apart from the row's link so navigating
// and managing never mix. The menu acts and gets out of the way: Rename hands over to the inline form in the row,
// Delete to the caller's confirmation, and Change color turns the same popover into the colour grid, where a pick saves
// at once and closes it. Guests can only recolour, so their "⋯" opens straight on the grid. The arrow keys, Home and End
// move through the menu; Escape closes it and returns focus to "⋯".

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Icon } from '@/components/ui/icon';
import { fieldOrNone, type FieldId } from '../fields';
import { FieldPicker } from './field-picker';

type CategoryRowMenuProps = {
    category: { name: string; fieldId: FieldId };
    onRecolor: (fieldId: FieldId) => void;
    onRename?: () => void;
    onDelete?: () => void;
};

type View = 'menu' | 'color';

const ITEM_CLASSES = 'flex min-h-11 w-full items-center gap-3 rounded-toggle px-3 text-left text-ui font-medium hover:bg-ink/6 focus-visible:bg-ink/6 lg:min-h-10 pointer-coarse:min-h-11';

export function CategoryRowMenu({ category, onRecolor, onRename, onDelete }: CategoryRowMenuProps) {
    const id = useId();
    const firstView: View = onRename || onDelete ? 'menu' : 'color';
    const [view, setView] = useState<View>(firstView);
    const [isOpen, setIsOpen] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const bodyRef = useRef<HTMLDivElement>(null);
    const field = fieldOrNone(category.fieldId);

    useEffect(() => {
        // Focus lands on the first item, or on the chosen colour, whenever the popover opens or turns to the grid.
        if (!isOpen)
            return;

        const target = view === 'menu' ? '[role="menuitem"]' : 'input:checked';

        bodyRef.current?.querySelector<HTMLElement>(target)?.focus();
    }, [isOpen, view]);

    // "⋯" has no tab stop, so focus the browser hands back to it on close goes to its row instead.
    function returnToRow() {
        const trigger = bodyRef.current?.closest('[popover]')?.previousElementSibling;

        if (trigger && document.activeElement === trigger)
            trigger.closest('li')?.querySelector<HTMLElement>('a[data-row-link]')?.focus();
    }

    function closeMenu() {
        bodyRef.current?.closest<HTMLElement>('[popover]')?.hidePopover();
    }

    function pick(fieldId: FieldId) {
        onRecolor(fieldId);
        setAnnouncement(fieldId === 'none' ? `${category.name} now has no color.` : `${category.name} now uses ${fieldOrNone(fieldId).name}.`);
        closeMenu();
    }

    function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
        const index = items.findIndex((item) => item === document.activeElement);
        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];

        if (next === undefined)
            return;

        event.preventDefault();
        items[(next + items.length) % items.length]?.focus();
    }

    const menuKind = firstView === 'menu' ? 'Actions' : 'Color';

    return (
        <>
            <ShellMenu
                label={view === 'menu' ? `Actions for ${category.name}` : `Color for ${category.name}`}
                placement="row-menu"
                role={view === 'menu' ? 'menu' : 'dialog'}
                onOpenChange={(open) => {
                    setIsOpen(open);

                    if (open)
                        return;

                    setView(firstView);
                    returnToRow();
                }}
                triggerTitle={`${menuKind} (Shift+F10)`}
                triggerTabIndex={-1}
                trigger={
                    <>
                        <Icon name="more" />
                        <span className="sr-only">
                            {menuKind} for {category.name}
                        </span>
                    </>
                }
                triggerClassName="grid size-11 place-items-center rounded-control text-ink-2 hover:bg-ink/8 hover:text-ink lg:size-8 pointer-coarse:size-11 [&:has(+:popover-open)]:text-ink [&:has(+:popover-open)]:shadow-[inset_0_0_0_1.5px_var(--color-ink)] row-menu-trigger"
            >
                <div ref={bodyRef}>
                    {view === 'menu' ? (
                        <div className="flex w-60 flex-col" onKeyDown={moveFocus}>
                            {onRename && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    aria-keyshortcuts="F2"
                                    onClick={() => {
                                        closeMenu();
                                        onRename();
                                    }}
                                    className={ITEM_CLASSES}
                                >
                                    <Icon name="edit" />
                                    Rename
                                    <kbd className="ml-auto rounded-tag border border-edge px-1.5 font-sans text-meta font-semibold text-ink-2 pointer-coarse:hidden">F2</kbd>
                                </button>
                            )}
                            <button type="button" role="menuitem" onClick={() => setView('color')} className={ITEM_CLASSES}>
                                <span aria-hidden="true" className="field-dot fill-edge mx-1 size-3 flex-none rounded-full" style={{ background: field.color }} />
                                Change color
                            </button>
                            {onDelete && (
                                <>
                                    <div role="separator" className="mx-1 my-1.5 border-t border-edge" />
                                    <button
                                        type="button"
                                        role="menuitem"
                                        aria-haspopup="dialog"
                                        onClick={() => {
                                            closeMenu();
                                            onDelete();
                                        }}
                                        className={`${ITEM_CLASSES} font-semibold text-error`}
                                    >
                                        <Icon name="delete" />
                                        Delete category…
                                    </button>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="min-w-[min(21rem,calc(100vw-2.5rem))]">
                            <p className="flex items-center justify-between gap-3 px-2 pt-1.5 pb-2.5 text-ui font-bold">
                                <span className="min-w-0 truncate">Color for {category.name}</span>
                                <span className="flex-none text-meta font-medium text-ink-2">{field.name}</span>
                            </p>
                            <FieldPicker name={`${id}-field`} legend={category.name} value={category.fieldId} onChange={pick} variant="labelled" />
                        </div>
                    )}
                </div>
            </ShellMenu>
            <p role="status" className="sr-only">
                {announcement}
            </p>
        </>
    );
}
