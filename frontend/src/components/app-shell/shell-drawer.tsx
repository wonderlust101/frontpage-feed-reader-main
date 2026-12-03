'use client';

// Below lg the navigation lives in a native modal <dialog>, which gives focus trapping, Escape and focus return. It
// also closes on any link click, the current page's included, since it can't wait for the URL to change. On phones it
// fills the screen: a strip of page beside it would be too narrow to show anything; from sm up it is a side drawer.
// Its contents are drawn only while it is open: a closed drawer would otherwise keep a second, hidden copy of the whole
// list in step with the sidebar on every change.

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useToastDrawer } from './shell-toast';
import { DESKTOP } from './sidebar-toggle';

export function ShellDrawer({ children }: { children: ReactNode }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const [isOpen, setIsOpen] = useState(false);
    const setToastDrawer = useToastDrawer();
    // Where focus is in the drawer, kept as it moves (the dialog hidden at lg may have dropped it before the change is
    // heard): null once it leaves for somewhere else; the row (by its key: a pinned feed has two) for a row, or its menu.
    const focusIn = useRef<{ key: string | null } | null>(null);
    // Whether "Open menu" has focus (kept as it moves: hidden at lg, it may have dropped it by the time that's heard).
    const isOpenerFocused = useRef(false);

    // From lg the drawer is hidden but a modal dialog still holds the page inert (a tablet turned with it open), so it
    // closes there; focus that was in it goes on to the same row in the sidebar.
    useEffect(() => {
        const desktop = matchMedia(DESKTOP);

        function closeOnDesktop() {
            const dialog = dialogRef.current;

            if (desktop.matches && isOpenerFocused.current) {
                // "Open menu" is hidden from lg: focus goes to the sidebar's own toggle, where the list now is.
                isOpenerFocused.current = false;
                requestAnimationFrame(() => document.querySelector<HTMLElement>('header [aria-controls="shell-sidebar"]')?.focus());
            }

            if (!desktop.matches || !dialog?.open)
                return;

            const focused = focusIn.current;

            // A row's bottom sheet open in the drawer is a modal of its own: it closes first, or the page stays inert.
            dialog.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((nested) => nested.close());
            dialog.close();
            focusIn.current = null;

            if (focused)
                focusInSidebar(focused.key ?? undefined);
        }

        desktop.addEventListener('change', closeOnDesktop);

        return () => desktop.removeEventListener('change', closeOnDesktop);
    }, []);

    function open() {
        setIsOpen(true);
        dialogRef.current?.showModal();
        // When the drawer has to scroll, the browser would focus its scrolling body, which shows no ring.
        closeRef.current?.focus();
        setToastDrawer?.(dialogRef.current);
    }

    // The dialog has no padding, so a click on the dialog itself is a click on its backdrop. A link that opens in a new tab
    // (a feed's website) leaves the page, and the drawer, where they were.
    function closeOnBackdropOrLink(event: MouseEvent<HTMLDialogElement>) {
        const isBackdrop = event.target === event.currentTarget;
        const link = event.target instanceof Element ? event.target.closest('a') : null;
        const isLink = link !== null && link.target !== '_blank';

        if (isBackdrop || isLink)
            event.currentTarget.close();
    }

    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                data-drawer-open
                onClick={open}
                onFocus={() => (isOpenerFocused.current = true)}
                onBlur={(event) => {
                    if (event.relatedTarget)
                        isOpenerFocused.current = false;
                }}
                className="tool-icon lg:hidden"
            >
                <Icon name="menu" />
                <span className="sr-only">Open menu</span>
            </button>
            <dialog
                ref={dialogRef}
                data-drawer
                aria-label="Menu"
                onClick={closeOnBackdropOrLink}
                onFocus={(event) => {
                    focusIn.current = { key: event.target.closest<HTMLElement>('[data-row-key]')?.dataset.rowKey ?? null };
                }}
                onBlur={(event) => {
                    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
                        focusIn.current = null;
                }}
                onClose={(event) => {
                    // React passes a nested dialog's close up the tree (a row menu's bottom sheet): only the drawer's own counts.
                    if (event.target !== event.currentTarget)
                        return;

                    setIsOpen(false);
                    setToastDrawer?.(null);
                }}
                className="m-0 h-dvh max-h-none w-full max-w-none sm:w-[min(var(--spacing-sidebar),calc(100vw-3rem))] bg-panel p-0 text-ink transition-[translate] duration-200 ease-out backdrop:bg-on-field/45 starting:open:-translate-x-full lg:hidden"
            >
                {/* The scroll padding is the logo strip's and the account row's height (in rem, as they grow with the text), so
                    a row focused by the keyboard never lands under either; while a toast shows above the account row, its
                    top (6rem up, as tall as it is drawn: ShellToast keeps --toast-room and data-toast); ShellNav keeps as much room after the
                    list, so its last rows can come up clear of it too. */}
                <div className="relative flex h-full scroll-pt-[3.5rem] scroll-pb-[5.75rem] flex-col [dialog[data-toast]_&]:scroll-pb-[calc(6.5rem+var(--toast-room,5.5rem))] gap-3 overflow-y-auto px-3 pt-2.5 pb-4">
                    {/* Exactly where the header's menu button was, at each of the header's padding steps. Fixed rather than
                        absolute, so it stays put while the list scrolls: the drawer sits at the screen's top-left, so the
                        screen's corner is the drawer's (and while it slides in, its translate makes it the containing block). */}
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        data-drawer-close
                        className="tool-icon fixed top-2.5 left-3 z-20 max-[24.375rem]:left-2 sm:left-5"
                    >
                        <Icon name="close" />
                        <span className="sr-only">Close menu</span>
                    </button>
                    {isOpen && children}
                </div>
            </dialog>
        </>
    );
}

// The sidebar draws the list once the screen is wide, a frame or two after the drawer closes: focus waits for the row,
// else (none, or no row had it) goes to the page.
function focusInSidebar(key: string | undefined, frames = 10) {
    // Something in the sidebar's list already took it (a rename form, open across the change, focuses its field).
    if (document.activeElement?.closest('aside [data-category-list]'))
        return;

    const row = key ? `aside [data-category-list] [data-row-key="${CSS.escape(key)}"]` : null;
    // The row's link, or its field while it is being renamed (the form stands in for the link).
    const link = row ? document.querySelector<HTMLElement>(`${row} > input, ${row} input, ${row} a[data-row-link]`) : null;

    if (link) {
        link.focus();

        return;
    }

    if (key && frames > 0)
        requestAnimationFrame(() => focusInSidebar(key, frames - 1));
    else
        document.getElementById('main')?.focus();
}
