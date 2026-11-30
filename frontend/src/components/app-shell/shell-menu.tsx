'use client';

// A button with a native popover panel: Escape, outside clicks and focus return come from the browser. Not role="menu":
// the panel holds ordinary links, buttons and radios, so it is a non-modal dialog named by `label`. Tabbing out of it
// closes it too, so an open panel never sits beside the control that has focus.

import { useId, type FocusEvent, type ReactNode } from 'react';

type ShellMenuProps = {
    label: string;
    trigger: ReactNode;
    triggerClassName: string;
    placement: 'below' | 'beside' | 'row' | 'card';
    children: ReactNode;
};

// `placement`: "below" a toolbar button, "beside" the rail's foot, "row" to the right of a panel row (else under it),
// or "card": a padless card beside the panel, its notch pointing back at the button.
export function ShellMenu({ label, trigger, triggerClassName, placement, children }: ShellMenuProps) {
    const id = useId();

    // Not when focus goes back to the trigger: its own click is about to toggle the panel.
    function closeWhenFocusLeaves(event: FocusEvent<HTMLDivElement>) {
        const panel = event.currentTarget;
        const next = event.relatedTarget;

        if (next && !panel.contains(next) && next !== panel.previousElementSibling && panel.matches(':popover-open'))
            panel.hidePopover();
    }

    return (
        <>
            <button type="button" popoverTarget={id} className={triggerClassName}>
                {trigger}
            </button>
            <div id={id} popover="auto" role="dialog" aria-label={label} data-placement={placement} onBlur={closeWhenFocusLeaves} className="menu-panel">
                {children}
            </div>
        </>
    );
}
