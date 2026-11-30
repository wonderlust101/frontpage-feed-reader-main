'use client';

// A button with a native popover panel: Escape, outside clicks and focus return come from the browser. Not role="menu":
// the panel holds ordinary links, buttons and radios, so it is a non-modal dialog named by `label`. Tabbing out of it
// closes it too, so an open panel never sits beside the control that has focus.

import { useId, type FocusEvent, type ReactNode } from 'react';

type ShellMenuProps = {
    label: string;
    trigger: ReactNode;
    // A hover hint on the trigger, such as its keyboard shortcut.
    triggerTitle?: string;
    triggerClassName: string;
    placement: 'below' | 'beside' | 'row' | 'card';
    children: ReactNode;
};

// `placement`: "below" a toolbar button, "beside" the rail's foot, "row" to the right of a panel row (else under it),
// or "card": a padless card beside the panel, its notch pointing back at the button.
export function ShellMenu({ label, trigger, triggerTitle, triggerClassName, placement, children }: ShellMenuProps) {
    const id = useId();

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
            <button type="button" popoverTarget={id} title={triggerTitle} className={triggerClassName}>
                {trigger}
            </button>
            <div id={id} popover="auto" role="dialog" aria-label={label} data-placement={placement} onBlur={closeWhenFocusLeaves} className="menu-panel">
                {children}
            </div>
        </>
    );
}
