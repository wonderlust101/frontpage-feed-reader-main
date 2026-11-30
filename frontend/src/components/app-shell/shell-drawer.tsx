'use client';

// Below lg the navigation lives in a native modal <dialog>, which gives focus trapping, Escape and focus return. It
// also closes on any link click, the current page's included, since it can't wait for the URL to change. On phones it
// fills the screen: a strip of page beside it would be too narrow to show anything; from sm up it is a side drawer.

import { useRef, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useToastDrawer } from './shell-toast';

export function ShellDrawer({ children }: { children: ReactNode }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const setToastDrawer = useToastDrawer();

    function open() {
        dialogRef.current?.showModal();
        // When the drawer has to scroll, the browser would focus its scrolling body, which shows no ring.
        closeRef.current?.focus();
        setToastDrawer?.(dialogRef.current);
    }

    // The dialog has no padding, so a click on the dialog itself is a click on its backdrop.
    function closeOnBackdropOrLink(event: MouseEvent<HTMLDialogElement>) {
        const isBackdrop = event.target === event.currentTarget;
        const isLink = event.target instanceof Element && event.target.closest('a') !== null;

        if (isBackdrop || isLink)
            event.currentTarget.close();
    }

    return (
        <>
            <button type="button" aria-haspopup="dialog" onClick={open} className="tool-icon lg:hidden">
                <Icon name="menu" />
                <span className="sr-only">Open menu</span>
            </button>
            <dialog
                ref={dialogRef}
                aria-label="Menu"
                onClick={closeOnBackdropOrLink}
                onClose={(event) => {
                    setToastDrawer?.(null);
                    event.currentTarget.querySelectorAll('details[open]').forEach((details) => details.removeAttribute('open'));
                }}
                className="m-0 h-dvh max-h-none w-full max-w-none sm:w-[min(var(--spacing-sidebar),calc(100vw-3rem))] bg-panel p-0 text-ink transition-[translate] duration-200 ease-out backdrop:bg-on-field/45 starting:open:-translate-x-full lg:hidden"
            >
                <div className="relative flex h-full flex-col gap-3 overflow-y-auto px-3 pt-2.5 pb-4">
                    {/* Exactly where the header's menu button was, at each of the header's padding steps. */}
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        data-drawer-close
                        className="tool-icon absolute top-2.5 left-3 max-[24.375rem]:left-2 sm:left-5"
                    >
                        <Icon name="close" />
                        <span className="sr-only">Close menu</span>
                    </button>
                    {children}
                </div>
            </dialog>
        </>
    );
}
