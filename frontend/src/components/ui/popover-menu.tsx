'use client';

// A button with a native popover (Escape, outside clicks and focus return come from the browser): a dialog named by
// `label` unless it passes role="menu". Tabbing out or following a link in it closes it, so it never outlives its use.

import { useEffect, useEffectEvent, useId, useRef, type FocusEvent, type MouseEvent, type ReactNode } from 'react';

interface PopoverMenuProps {
    label: string;
    trigger: ReactNode;
    // A hover hint on the trigger, such as its keyboard shortcut.
    triggerTitle?: string;
    // -1 where the trigger is reached another way (a category row's "⋯" opens from its row with Shift+F10).
    triggerTabIndex?: number;
    triggerClassName: string;
    placement: 'below' | 'row' | 'row-menu' | 'field';
    role?: 'dialog' | 'menu';
    onOpenChange?: (open: boolean) => void;
    children: ReactNode;
}

// `placement`: "below" a header button (above it in the drawer's account row), "row" to the right of a sidebar row,
// "row-menu" a compact menu beside a row's "⋯", or "field" under a form control.
export function PopoverMenu({ label, trigger, triggerTitle, triggerTabIndex, triggerClassName, placement, role = 'dialog', onOpenChange, children }: PopoverMenuProps) {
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

    // A link in the panel moves to another page, which the panel would otherwise stay open over. Focus is let go rather
    // than handed back to the trigger, so the new page can take it (the reader's shell puts it on the page's heading). A
    // link to this same page just closes the panel, and the browser gives focus back to the trigger; a modified click
    // (a new tab or window) leaves the panel be, since this page stays.
    function closeOnLink(event: MouseEvent<HTMLDivElement>) {
        const link = event.target instanceof Element ? event.target.closest('a[href]') : null;

        if (!(link instanceof HTMLAnchorElement) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;

        event.currentTarget.hidePopover();

        if (link.pathname + link.search !== window.location.pathname + window.location.search && document.activeElement instanceof HTMLElement)
            document.activeElement.blur();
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
                onClick={closeOnLink}
                className="menu-panel"
            >
                {children}
            </div>
        </>
    );
}
