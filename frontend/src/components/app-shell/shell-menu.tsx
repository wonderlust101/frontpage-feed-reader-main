'use client';

// A button with a native popover panel: Escape, outside clicks and focus return come from the browser. By default a
// non-modal dialog named by `label`, since most panels hold ordinary links, buttons and radios; a panel of actions
// passes role="menu". Tabbing out of it closes it too, so an open panel never sits beside the control that has focus.

import { useEffect, useEffectEvent, useId, useRef, type FocusEvent, type ReactNode } from 'react';

type ShellMenuProps = {
    label: string;
    trigger: ReactNode;
    // A hover hint on the trigger, such as its keyboard shortcut.
    triggerTitle?: string;
    // -1 where the trigger is reached another way (a category row's "⋯" opens from its row with Shift+F10).
    triggerTabIndex?: number;
    triggerClassName: string;
    placement: 'below' | 'beside' | 'row' | 'row-menu' | 'field';
    role?: 'dialog' | 'menu';
    onOpenChange?: (open: boolean) => void;
    children: ReactNode;
};

// `placement`: "below" a toolbar button, "beside" the rail's foot, "row" to the right of a panel row (else under it),
// "row-menu" a compact menu beside a row's "⋯", or "field" under a form control.
export function ShellMenu({ label, trigger, triggerTitle, triggerTabIndex, triggerClassName, placement, role = 'dialog', onOpenChange, children }: ShellMenuProps) {
    const id = useId();
    const panelRef = useRef<HTMLDivElement>(null);
    const reportToggle = useEffectEvent((event: ToggleEvent) => onOpenChange?.(event.newState === 'open'));

    useEffect(() => {
        const panel = panelRef.current;

        panel?.addEventListener('toggle', reportToggle);

        return () => panel?.removeEventListener('toggle', reportToggle);
    }, []);

    // Not when focus goes back to the trigger (its own click is about to toggle the panel), nor to an element around the
    // panel: pressing a swatch in the phone drawer focuses the drawer's <dialog>, and closing then would lose the press.
    function closeWhenFocusLeaves(event: FocusEvent<HTMLDivElement>) {
        const panel = event.currentTarget;
        const next = event.relatedTarget;
        const hasLeft = next !== null && !panel.contains(next) && !next.contains(panel);

        if (hasLeft && next !== panel.previousElementSibling && panel.matches(':popover-open'))
            panel.hidePopover();
    }

    return (
        <>
            <button type="button" popoverTarget={id} title={triggerTitle} tabIndex={triggerTabIndex} aria-haspopup={role === 'menu' ? 'menu' : undefined} className={triggerClassName}>
                {trigger}
            </button>
            <div
                ref={panelRef}
                id={id}
                popover="auto"
                role={role}
                aria-label={label}
                data-placement={placement}
                onBlur={closeWhenFocusLeaves}
                className="menu-panel"
            >
                {children}
            </div>
        </>
    );
}
